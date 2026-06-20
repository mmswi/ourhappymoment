import { boolean, index, integer, jsonb, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { channelEnum } from '@/lib/db/enums'

type Audience = { scope: 'all' | 'pending' | 'confirmed' }

// offset_days (60/30/14/7) OR absolute_at. Worker schedules sends from weddings.event_date.
export const reminderRules = pgTable(
  'reminder_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    offsetDays: integer('offset_days'),
    absoluteAt: timestamp('absolute_at', { withTimezone: true }),
    channel: channelEnum('channel').notNull(),
    audience: jsonb('audience').$type<Audience>().notNull(),
    isEnabled: boolean('is_enabled').notNull().default(true),
    ...timestamps(),
  },
  (t) => [index('reminder_rules_wedding_idx').on(t.weddingId)],
)
