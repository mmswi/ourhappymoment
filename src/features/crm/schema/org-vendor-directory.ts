import { index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { organizations } from '@/features/crm/schema/organizations'
import { currencyColumn, timestamps } from '@/lib/db/columns'
import { vendorCategoryEnum } from '@/lib/db/enums'

// Reusable vendor template — COPIED into a wedding's vendors (21), never read by wedding-scoped code.
export const orgVendorDirectory = pgTable(
  'org_vendor_directory',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    category: vendorCategoryEnum('category').notNull(),
    name: text('name').notNull(),
    contactPerson: text('contact_person'),
    phone: text('phone'),
    email: text('email'),
    website: text('website'),
    defaultContractValueMinor: integer('default_contract_value_minor'),
    currency: currencyColumn(),
    notes: text('notes'),
    ...timestamps(),
  },
  (t) => [index('org_vendor_directory_org_idx').on(t.organizationId)],
)
