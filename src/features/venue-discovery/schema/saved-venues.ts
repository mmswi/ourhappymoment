import { index, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { users } from '@/features/accounts/schema/users'
import { venues } from '@/features/venue-discovery/schema/venues'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'

// Wedding-scoped join — the only tenant table in this feature (follows the usual weddingId + RBAC).
export const savedVenues = pgTable(
  'saved_venues',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    venueId: uuid('venue_id')
      .notNull()
      .references(() => venues.id, { onDelete: 'cascade' }),
    notes: text('notes'),
    savedBy: uuid('saved_by').references(() => users.id),
    ...timestamps(),
  },
  (t) => [
    index('saved_venues_wedding_idx').on(t.weddingId),
    uniqueIndex('saved_venues_unique').on(t.weddingId, t.venueId), // saved once per wedding
  ],
)
