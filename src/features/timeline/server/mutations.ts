import 'server-only'
import { and, eq, sql } from 'drizzle-orm'
import { timelineEvents } from '@/features/timeline/schema/timeline-events'
import type { TimelineEventInput } from '@/features/timeline/validation'
import { db, withTransaction } from '@/lib/db/client'

export const addTimelineEvent = async (input: TimelineEventInput): Promise<string> => {
  const max = await db
    .select({ m: sql<number>`coalesce(max(${timelineEvents.sortOrder}), -1)::int` })
    .from(timelineEvents)
    .where(eq(timelineEvents.weddingId, input.weddingId))
  const rows = await db
    .insert(timelineEvents)
    .values({
      weddingId: input.weddingId,
      title: input.title,
      startsAt: input.startsAt ?? null,
      timeOfDay: input.timeOfDay ?? null,
      durationMinutes: input.durationMinutes ?? null,
      description: input.description ?? null,
      kind: input.kind,
      visibility: input.visibility,
      sortOrder: (max[0]?.m ?? -1) + 1,
    })
    .returning({ id: timelineEvents.id })
  const id = rows[0]?.id
  if (!id) throw new Error('addTimelineEvent: insert returned no row')
  return id
}

export const deleteTimelineEvent = async (weddingId: string, id: string): Promise<boolean> => {
  const result = await db
    .delete(timelineEvents)
    .where(and(eq(timelineEvents.id, id), eq(timelineEvents.weddingId, weddingId)))
    .returning({ id: timelineEvents.id })
  return result.length > 0
}

// Reorder: assign sort_order from array index in one transaction (only this wedding's ids).
export const reorderTimeline = async (weddingId: string, orderedIds: string[]): Promise<void> => {
  await withTransaction(async (tx) => {
    for (let i = 0; i < orderedIds.length; i += 1) {
      await tx
        .update(timelineEvents)
        .set({ sortOrder: i, updatedAt: new Date() })
        .where(
          and(
            eq(timelineEvents.id, orderedIds[i] as string),
            eq(timelineEvents.weddingId, weddingId),
          ),
        )
    }
  })
}
