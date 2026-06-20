import { index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { accommodations } from '@/features/accommodation/schema/accommodations'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'

export const rooms = pgTable(
  'rooms',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    accommodationId: uuid('accommodation_id')
      .notNull()
      .references(() => accommodations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    capacity: integer('capacity').notNull().default(2),
    notes: text('notes'),
    ...timestamps(),
  },
  (t) => [index('rooms_accommodation_idx').on(t.accommodationId)],
)
