import { index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { weddings } from '@/features/weddings/schema/weddings'
import { currencyColumn, timestamps } from '@/lib/db/columns'
import { vendorCategoryEnum } from '@/lib/db/enums'

// Money is integer minor units + currency (01 §6); single currency per wedding.
export const vendors = pgTable(
  'vendors',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    category: vendorCategoryEnum('category').notNull(),
    name: text('name').notNull(),
    contactPerson: text('contact_person'),
    phone: text('phone'),
    email: text('email'),
    website: text('website'),
    contractValueMinor: integer('contract_value_minor').notNull().default(0),
    currency: currencyColumn(),
    notes: text('notes'),
    ...timestamps(),
  },
  (t) => [index('vendors_wedding_idx').on(t.weddingId)],
)
