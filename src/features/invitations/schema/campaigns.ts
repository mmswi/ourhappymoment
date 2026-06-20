import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { campaignTypeEnum, channelEnum } from '@/lib/db/enums'

// Audience is a stored filter resolved server-side into a concrete recipient set.
type Audience = { scope: 'all' | 'pending' | 'confirmed' }

export const campaigns = pgTable(
  'campaigns',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    type: campaignTypeEnum('type').notNull(),
    channel: channelEnum('channel').notNull(),
    // draft | scheduled | sending | sent (not a shared §7 enum — kept as text).
    status: text('status').notNull().default('draft'),
    scheduledFor: timestamp('scheduled_for', { withTimezone: true }),
    templateKey: text('template_key').notNull(),
    audience: jsonb('audience').$type<Audience>().notNull(),
    createdBy: uuid('created_by').notNull(),
    ...timestamps(),
  },
  (t) => [index('campaigns_wedding_idx').on(t.weddingId)],
)
