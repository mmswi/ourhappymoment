import { sql } from 'drizzle-orm'
import { check, index, integer, pgTable, text, time, timestamp, uuid } from 'drizzle-orm/pg-core'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { timelineKindEnum, timelineVisibilityEnum } from '@/lib/db/enums'

// Anchor invariant: exactly one of starts_at (absolute UTC) / time_of_day (wall-clock) — DB CHECK.
export const timelineEvents = pgTable(
  'timeline_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    timeOfDay: time('time_of_day'),
    durationMinutes: integer('duration_minutes'),
    description: text('description'),
    kind: timelineKindEnum('kind').notNull().default('custom'),
    visibility: timelineVisibilityEnum('visibility').notNull().default('public'),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    index('timeline_events_wedding_idx').on(t.weddingId),
    index('timeline_events_order_idx').on(t.weddingId, t.visibility, t.sortOrder),
    check('timeline_events_anchor', sql`(${t.startsAt} is null) <> (${t.timeOfDay} is null)`),
  ],
)
