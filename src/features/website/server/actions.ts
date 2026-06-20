'use server'

import { revalidatePath, revalidateTag } from 'next/cache'
import { publishSite, reorderSections, upsertSection } from '@/features/website/server/mutations'
import {
  publishSiteSchema,
  reorderSectionsSchema,
  saveSectionSchema,
} from '@/features/website/validation'
import { getWeddingSlugById } from '@/features/weddings/server/queries'
import { authorizeMember } from '@/lib/auth/access'
import { emit } from '@/lib/events/emit'
import { withAction } from '@/lib/observability/action-wrapper'
import { type ActionResult, invalid, notFound, ok } from '@/lib/observability/result'
import { invalidateWeddingSite } from '@/lib/redis/cache'
import { cacheTag } from '@/lib/redis/keys'

const revalidateSite = async (weddingId: string): Promise<void> => {
  const slug = await getWeddingSlugById(weddingId)
  if (slug) {
    await invalidateWeddingSite(slug)
    revalidateTag(cacheTag.weddingSite(slug))
  }
  revalidatePath(`/weddings/${weddingId}/website`)
}

export const saveSectionAction = async (raw: unknown): Promise<ActionResult<{ saved: true }>> =>
  withAction('website.saveSection', async () => {
    const parsed = saveSectionSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'wedding.edit')
    if (!access.ok) return access.error
    await upsertSection(parsed.data)
    await revalidateSite(parsed.data.weddingId)
    return ok({ saved: true })
  })

export const reorderSectionsAction = async (
  raw: unknown,
): Promise<ActionResult<{ reordered: true }>> =>
  withAction('website.reorder', async () => {
    const parsed = reorderSectionsSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'wedding.edit')
    if (!access.ok) return access.error
    await reorderSections(parsed.data.weddingId, parsed.data.orderedIds)
    await revalidateSite(parsed.data.weddingId)
    return ok({ reordered: true })
  })

export const publishSiteAction = async (raw: unknown): Promise<ActionResult<{ slug: string }>> =>
  withAction('website.publish', async () => {
    const parsed = publishSiteSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'wedding.publish')
    if (!access.ok) return access.error
    await publishSite(parsed.data.weddingId)
    const slug = await getWeddingSlugById(parsed.data.weddingId)
    if (!slug) return notFound()
    await emit('wedding.published', { weddingId: parsed.data.weddingId, slug })
    await revalidateSite(parsed.data.weddingId)
    return ok({ slug })
  })
