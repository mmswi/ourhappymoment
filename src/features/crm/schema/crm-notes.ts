import { index, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { users } from '@/features/accounts/schema/users'
import { crmClients } from '@/features/crm/schema/crm-clients'
import { organizations } from '@/features/crm/schema/organizations'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'

// Internal only — never shown in a guest or couple view (32).
export const crmNotes = pgTable(
  'crm_notes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    clientId: uuid('client_id').references(() => crmClients.id, { onDelete: 'cascade' }),
    weddingId: uuid('wedding_id').references(() => weddings.id, { onDelete: 'set null' }),
    body: text('body').notNull(),
    authorUserId: uuid('author_user_id').references(() => users.id),
    ...timestamps(),
  },
  (t) => [
    index('crm_notes_org_idx').on(t.organizationId),
    index('crm_notes_client_idx').on(t.clientId),
  ],
)
