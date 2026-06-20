import { boolean, doublePrecision, index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { timestamps } from '@/lib/db/columns'
import { venuePriceBandEnum, venueTypeEnum } from '@/lib/db/enums'

// GLOBAL CROSS-TENANT CATALOG — the ONE documented tenancy exception (28). NO wedding_id; NOT tenant
// data. Directory reads are allowed to any authenticated user. Do NOT "fix" this by adding wedding_id.
export const venues = pgTable(
  'venues',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    type: venueTypeEnum('type').notNull(),
    city: text('city').notNull(),
    address: text('address'),
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),
    capacityMin: integer('capacity_min'),
    capacityMax: integer('capacity_max'),
    priceBand: venuePriceBandEnum('price_band'),
    isIndoor: boolean('is_indoor').notNull().default(false),
    isOutdoor: boolean('is_outdoor').notNull().default(false),
    rating: integer('rating'), // 0–500 (= 0.0–5.0 ×100); integer, no floats
    ...timestamps(),
  },
  (t) => [
    index('venues_city_idx').on(t.city),
    index('venues_capacity_idx').on(t.capacityMin, t.capacityMax),
    index('venues_flags_idx').on(t.priceBand, t.isIndoor, t.isOutdoor),
  ],
)
