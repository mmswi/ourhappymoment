import { sql } from 'drizzle-orm'
import { check, index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { guests } from '@/features/guests/schema/guests'
import { registryItems } from '@/features/registry/schema/registry-items'
import { weddings } from '@/features/weddings/schema/weddings'
import { currencyColumn, timestamps } from '@/lib/db/columns'
import { registryContributionStatusEnum } from '@/lib/db/enums'

export const registryContributions = pgTable(
  'registry_contributions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    registryItemId: uuid('registry_item_id')
      .notNull()
      .references(() => registryItems.id, { onDelete: 'cascade' }),
    guestId: uuid('guest_id').references(() => guests.id, { onDelete: 'set null' }), // null = offline
    amountMinor: integer('amount_minor').notNull(),
    currency: currencyColumn(),
    message: text('message'),
    status: registryContributionStatusEnum('status').notNull().default('pending'),
    ...timestamps(),
  },
  (t) => [
    index('registry_contributions_wedding_idx').on(t.weddingId),
    index('registry_contributions_item_idx').on(t.registryItemId, t.status),
    check('registry_contributions_amount_positive', sql`${t.amountMinor} > 0`),
  ],
)
