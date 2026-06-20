'use server'

import { revalidatePath, revalidateTag } from 'next/cache'
import { z } from 'zod'
import {
  createGenerationRecord,
  deleteGeneration,
  markApplied,
} from '@/features/ai/server/mutations'
import { getGeneration } from '@/features/ai/server/queries'
import { generateContentSchema } from '@/features/ai/validation'
import { upsertSection } from '@/features/website/server/mutations'
import { getWeddingSlugById } from '@/features/weddings/server/queries'
import { authorizeMember } from '@/lib/auth/access'
import { getPrincipal } from '@/lib/auth/session'
import { emit } from '@/lib/events/emit'
import { withAction } from '@/lib/observability/action-wrapper'
import {
  type ActionResult,
  invalid,
  notFound,
  ok,
  rateLimited,
  unauthorized,
} from '@/lib/observability/result'
import { invalidateWeddingSite } from '@/lib/redis/cache'
import { cacheTag } from '@/lib/redis/keys'
import { rateLimit } from '@/lib/redis/rate-limit'

export const requestGenerationAction = async (
  raw: unknown,
): Promise<ActionResult<{ generationId: string }>> =>
  withAction('ai.request', async () => {
    const parsed = generateContentSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'ai.use')
    if (!access.ok) return access.error
    const principal = await getPrincipal()
    if (principal.type !== 'user') return unauthorized()

    // Cost/abuse ceiling: per wedding + principal.
    const limit = await rateLimit({
      action: 'ai-generate',
      key: `${parsed.data.weddingId}:${principal.userId}`,
      limit: 30,
      windowSeconds: 3600,
    })
    if (!limit.ok) return rateLimited(limit.retryAfterSeconds)

    const generationId = await createGenerationRecord({
      weddingId: parsed.data.weddingId,
      kind: parsed.data.kind,
      locale: parsed.data.locale,
      brief: parsed.data.brief,
      createdBy: principal.userId,
    })
    await emit('ai.generation_requested', { weddingId: parsed.data.weddingId, generationId })
    revalidatePath(`/weddings/${parsed.data.weddingId}/ai`)
    return ok({ generationId })
  })

const discardSchema = z.object({ weddingId: z.uuid(), generationId: z.uuid() })
export const discardGenerationAction = async (
  raw: unknown,
): Promise<ActionResult<{ discarded: true }>> =>
  withAction('ai.discard', async () => {
    const parsed = discardSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'ai.use')
    if (!access.ok) return access.error
    const didDelete = await deleteGeneration(parsed.data.weddingId, parsed.data.generationId)
    if (!didDelete) return notFound()
    revalidatePath(`/weddings/${parsed.data.weddingId}/ai`)
    return ok({ discarded: true })
  })

// Apply a ready website-copy draft to a website section (its locale slot). Destination feature's
// review-before-publish flow takes over. Other destinations (faq/templates) are TODO(30).
const applySchema = z.object({
  weddingId: z.uuid(),
  generationId: z.uuid(),
  sectionType: z.enum(['hero', 'story', 'event_details', 'dress_code', 'faq', 'contact']),
})
export const applyGenerationAction = async (
  raw: unknown,
): Promise<ActionResult<{ applied: true }>> =>
  withAction('ai.apply', async () => {
    const parsed = applySchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    // ai.use AND the destination capability (website edit).
    const aiAccess = await authorizeMember(parsed.data.weddingId, 'ai.use')
    if (!aiAccess.ok) return aiAccess.error
    const editAccess = await authorizeMember(parsed.data.weddingId, 'wedding.edit')
    if (!editAccess.ok) return editAccess.error

    const generation = await getGeneration(parsed.data.weddingId, parsed.data.generationId)
    if (!generation || generation.status !== 'ready' || !generation.output) return notFound()

    // Write the draft into the section's locale slot (only the generated locale).
    await upsertSection({
      weddingId: parsed.data.weddingId,
      type: parsed.data.sectionType,
      isVisible: true,
      content: {
        ro: generation.locale === 'ro' ? { body: generation.output } : {},
        en: generation.locale === 'en' ? { body: generation.output } : {},
      },
    })
    await markApplied(parsed.data.weddingId, parsed.data.generationId)

    const slug = await getWeddingSlugById(parsed.data.weddingId)
    if (slug) {
      await invalidateWeddingSite(slug)
      revalidateTag(cacheTag.weddingSite(slug))
    }
    revalidatePath(`/weddings/${parsed.data.weddingId}/ai`)
    return ok({ applied: true })
  })
