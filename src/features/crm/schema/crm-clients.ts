import { index, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { organizations } from '@/features/crm/schema/organizations'
import { weddings } from '@/features/weddings/schema/weddings'
import { currencyColumn, moneyMinor, timestamps } from '@/lib/db/columns'
import { crmClientStatusEnum } from '@/lib/db/enums'

// A client is the org's record of one wedding; revenue lives here (32 §revenue grain).
export const crmClients = pgTable(
  'crm_clients',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    displayName: text('display_name').notNull(),
    contactName: text('contact_name'),
    contactPhone: text('contact_phone'),
    contactEmail: text('contact_email'),
    weddingId: uuid('wedding_id').references(() => weddings.id, { onDelete: 'set null' }),
    status: crmClientStatusEnum('status').notNull().default('lead'),
    contractValueMinor: moneyMinor('contract_value_minor'),
    collectedMinor: moneyMinor('collected_minor'),
    currency: currencyColumn(),
    notes: text('notes'),
    ...timestamps(),
  },
  (t) => [
    index('crm_clients_org_idx').on(t.organizationId),
    index('crm_clients_wedding_idx').on(t.weddingId),
  ],
)
