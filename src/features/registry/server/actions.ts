'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { isValidItemShape } from '@/features/registry/domain/progress'
import {
  archiveRegistryItem,
  confirmContribution,
  createRegistryItem,
  recordContribution,
} from '@/features/registry/server/mutations'
import { recordContributionSchema, registryItemSchema } from '@/features/registry/validation'
import { getWeddingCurrency } from '@/features/weddings/server/queries'
import { authorizeGuest, authorizeMember } from '@/lib/auth/access'
import { emit } from '@/lib/events/emit'
import { withAction } from '@/lib/observability/action-wrapper'
import {
  type ActionResult,
  conflict,
  invalid,
  notFound,
  ok,
  rateLimited,
} from '@/lib/observability/result'
import { invalidate } from '@/lib/redis/cache'
import { cacheKey } from '@/lib/redis/keys'
import { rateLimit } from '@/lib/redis/rate-limit'

const refresh = async (weddingId: string): Promise<void> => {
  await invalidate([cacheKey.registry(weddingId)])
  revalidatePath(`/weddings/${weddingId}/registry`)
}

export const createRegistryItemAction = async (
  raw: unknown,
): Promise<ActionResult<{ id: string }>> =>
  withAction('registry.createItem', async () => {
    const parsed = registryItemSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'registry.manage')
    if (!access.ok) return access.error
    if (!isValidItemShape(parsed.data.kind, parsed.data.targetMinor ?? null)) {
      return conflict('errors.registry.targetRequired')
    }
    const currency = (await getWeddingCurrency(parsed.data.weddingId)) ?? 'RON'
    const id = await createRegistryItem(parsed.data, currency)
    await refresh(parsed.data.weddingId)
    return ok({ id })
  })

const archiveSchema = z.object({ weddingId: z.uuid(), itemId: z.uuid() })
export const archiveRegistryItemAction = async (
  raw: unknown,
): Promise<ActionResult<{ archived: true }>> =>
  withAction('registry.archiveItem', async () => {
    const parsed = archiveSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'registry.manage')
    if (!access.ok) return access.error
    const didArchive = await archiveRegistryItem(parsed.data.weddingId, parsed.data.itemId)
    if (!didArchive) return notFound()
    await refresh(parsed.data.weddingId)
    return ok({ archived: true })
  })

// Guest contribution — recorded as PENDING (D8: real payment deferred; couple confirms manually).
export const recordContributionAction = async (
  raw: unknown,
): Promise<ActionResult<{ id: string }>> =>
  withAction('registry.contribute', async () => {
    const parsed = recordContributionSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeGuest('registry.contribute')
    if (!access.ok) return access.error
    const limit = await rateLimit({
      action: 'registry-contribute',
      key: access.guestId,
      limit: 20,
      windowSeconds: 3600,
    })
    if (!limit.ok) return rateLimited(limit.retryAfterSeconds)
    const id = await recordContribution({
      weddingId: access.weddingId,
      registryItemId: parsed.data.registryItemId,
      guestId: access.guestId,
      amountMinor: parsed.data.amountMinor,
      message: parsed.data.message,
      status: 'pending',
    })
    if (!id) return notFound()
    await emit('registry.contribution_received', {
      weddingId: access.weddingId,
      itemId: parsed.data.registryItemId,
      contributionId: id,
    })
    return ok({ id })
  })

const confirmSchema = z.object({ weddingId: z.uuid(), contributionId: z.uuid() })
export const confirmContributionAction = async (
  raw: unknown,
): Promise<ActionResult<{ confirmed: true }>> =>
  withAction('registry.confirm', async () => {
    const parsed = confirmSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'registry.manage')
    if (!access.ok) return access.error
    const itemId = await confirmContribution(parsed.data.weddingId, parsed.data.contributionId)
    if (!itemId) return notFound()
    await emit('registry.contribution_received', {
      weddingId: parsed.data.weddingId,
      itemId,
      contributionId: parsed.data.contributionId,
    })
    await refresh(parsed.data.weddingId)
    return ok({ confirmed: true })
  })
