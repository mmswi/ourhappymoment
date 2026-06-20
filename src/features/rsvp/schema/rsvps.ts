import { boolean, index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { guestGroups } from '@/features/guests/schema/guest-groups'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { rsvpStatusEnum } from '@/lib/db/enums'

// The household-level response — exactly one per guest_group (01 §3, §4).
export const rsvps = pgTable(
  'rsvps',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    guestGroupId: uuid('guest_group_id')
      .notNull()
      .references(() => guestGroups.id, { onDelete: 'cascade' }),
    status: rsvpStatusEnum('status').notNull().default('pending'),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    message: text('message'), // personal message to the couple
    needsAccommodation: boolean('needs_accommodation').notNull().default(false),
    needsTransport: boolean('needs_transport').notNull().default(false),
    source: text('source').notNull().default('magic_link'), // magic_link | manual
    ...timestamps(),
  },
  (t) => [
    index('rsvps_wedding_idx').on(t.weddingId),
    uniqueIndex('rsvps_group_idx').on(t.guestGroupId), // exactly one response per household
    index('rsvps_status_idx').on(t.weddingId, t.status),
  ],
)
