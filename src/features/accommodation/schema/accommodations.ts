import { doublePrecision, index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { accommodationTypeEnum } from '@/lib/db/enums'

export const accommodations = pgTable(
  'accommodations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    type: accommodationTypeEnum('type').notNull().default('hotel'),
    address: text('address'),
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),
    contactName: text('contact_name'),
    contactPhone: text('contact_phone'),
    contactEmail: text('contact_email'),
    capacity: integer('capacity'),
    checkInInstructions: text('check_in_instructions'),
    ...timestamps(),
  },
  (t) => [index('accommodations_wedding_idx').on(t.weddingId)],
)
