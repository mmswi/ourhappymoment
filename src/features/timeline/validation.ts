import { z } from 'zod'

export const timelineKindSchema = z.enum([
  'ceremony',
  'welcome_drinks',
  'dinner',
  'first_dance',
  'cake',
  'bouquet_toss',
  'custom',
])

// Exactly one anchor: an absolute date-time OR a venue-local time-of-day (HH:mm).
export const timelineEventSchema = z
  .object({
    weddingId: z.uuid(),
    title: z.string().trim().min(1).max(160),
    startsAt: z.coerce.date().optional(),
    timeOfDay: z
      .string()
      .regex(/^\d{2}:\d{2}$/)
      .optional(),
    durationMinutes: z.coerce.number().int().positive().max(1440).optional(),
    description: z.string().max(2000).optional(),
    kind: timelineKindSchema.default('custom'),
    visibility: z.enum(['public', 'planner_only']).default('public'),
  })
  .refine((e) => (e.startsAt !== undefined) !== (e.timeOfDay !== undefined), {
    message: 'errors.timeline.anchor',
    path: ['timeOfDay'],
  })
export type TimelineEventInput = z.infer<typeof timelineEventSchema>

export const reorderTimelineSchema = z.object({
  weddingId: z.uuid(),
  orderedIds: z.array(z.uuid()).min(1),
})
