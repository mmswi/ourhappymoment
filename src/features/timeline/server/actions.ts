'use server'

import { revalidatePath, revalidateTag } from 'next/cache'
import { z } from 'zod'
import {
  addTimelineEvent,
  deleteTimelineEvent,
  reorderTimeline,
} from '@/features/timeline/server/mutations'
import { reorderTimelineSchema, timelineEventSchema } from '@/features/timeline/validation'
import { getWeddingSlugById } from '@/features/weddings/server/queries'
import { authorizeMember } from '@/lib/auth/access'
import { withAction } from '@/lib/observability/action-wrapper'
import { type ActionResult, invalid, notFound, ok } from '@/lib/observability/result'
import { invalidate } from '@/lib/redis/cache'
import { cacheKey, cacheTag } from '@/lib/redis/keys'

const refresh = async (weddingId: string): Promise<void> => {
  await invalidate([cacheKey.timeline(weddingId)])
  revalidateTag(cacheTag.timeline(weddingId))
  const slug = await getWeddingSlugById(weddingId)
  if (slug) {
    await invalidate([cacheKey.weddingSite(slug)]) // 18 may inline the timeline
    revalidateTag(cacheTag.weddingSite(slug))
  }
  revalidatePath(`/weddings/${weddingId}/timeline`)
}

export const addTimelineEventAction = async (raw: unknown): Promise<ActionResult<{ id: string }>> =>
  withAction('timeline.add', async () => {
    const parsed = timelineEventSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'timeline.manage')
    if (!access.ok) return access.error
    const id = await addTimelineEvent(parsed.data)
    await refresh(parsed.data.weddingId)
    return ok({ id })
  })

const deleteSchema = z.object({ weddingId: z.uuid(), eventId: z.uuid() })
export const deleteTimelineEventAction = async (
  raw: unknown,
): Promise<ActionResult<{ deleted: true }>> =>
  withAction('timeline.delete', async () => {
    const parsed = deleteSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'timeline.manage')
    if (!access.ok) return access.error
    const didDelete = await deleteTimelineEvent(parsed.data.weddingId, parsed.data.eventId)
    if (!didDelete) return notFound()
    await refresh(parsed.data.weddingId)
    return ok({ deleted: true })
  })

export const reorderTimelineAction = async (
  raw: unknown,
): Promise<ActionResult<{ reordered: true }>> =>
  withAction('timeline.reorder', async () => {
    const parsed = reorderTimelineSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'timeline.manage')
    if (!access.ok) return access.error
    await reorderTimeline(parsed.data.weddingId, parsed.data.orderedIds)
    await refresh(parsed.data.weddingId)
    return ok({ reordered: true })
  })
