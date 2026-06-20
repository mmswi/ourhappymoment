import 'server-only'
import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { timelineEvents } from '@/features/timeline/schema/timeline-events'
import { db } from '@/lib/db/client'
import { getOrSet } from '@/lib/redis/cache'
import { cacheKey } from '@/lib/redis/keys'

export type TimelineEventRow = typeof timelineEvents.$inferSelect

export const listTimelineForPlanner = (weddingId: string): Promise<TimelineEventRow[]> =>
  db
    .select()
    .from(timelineEvents)
    .where(eq(timelineEvents.weddingId, weddingId))
    .orderBy(asc(timelineEvents.sortOrder))

export type PublicTimelineItem = {
  id: string
  title: string
  startsAt: string | null
  timeOfDay: string | null
  durationMinutes: number | null
  description: string | null
  kind: string
}

const publicTimelineSchema = z.array(
  z.object({
    id: z.string(),
    title: z.string(),
    startsAt: z.string().nullable(),
    timeOfDay: z.string().nullable(),
    durationMinutes: z.number().nullable(),
    description: z.string().nullable(),
    kind: z.string(),
  }),
)

// Public timeline DTO (18 renders this) — read-through cache, only visibility='public'.
export const getPublicTimeline = (weddingId: string): Promise<PublicTimelineItem[]> =>
  getOrSet({
    key: cacheKey.timeline(weddingId),
    ttlSeconds: 3600,
    schema: publicTimelineSchema,
    load: async () => {
      const rows = await db
        .select()
        .from(timelineEvents)
        .where(
          and(eq(timelineEvents.weddingId, weddingId), eq(timelineEvents.visibility, 'public')),
        )
        .orderBy(asc(timelineEvents.sortOrder))
      return rows.map((r) => ({
        id: r.id,
        title: r.title,
        startsAt: r.startsAt ? r.startsAt.toISOString() : null,
        timeOfDay: r.timeOfDay,
        durationMinutes: r.durationMinutes,
        description: r.description,
        kind: r.kind,
      }))
    },
  })
