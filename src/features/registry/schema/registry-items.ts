import { sql } from 'drizzle-orm'
import { check, index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { weddings } from '@/features/weddings/schema/weddings'
import { currencyColumn, moneyMinor, timestamps } from '@/lib/db/columns'
import { registryItemStatusEnum, registryKindEnum } from '@/lib/db/enums'

export const registryItems = pgTable(
  'registry_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    kind: registryKindEnum('kind').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    targetMinor: integer('target_minor'), // required iff honeymoon_fund (validated in mutation)
    receivedMinor: moneyMinor('received_minor'), // = SUM(confirmed), recomputed
    currency: currencyColumn(),
    url: text('url'),
    imageKey: text('image_key'),
    status: registryItemStatusEnum('status').notNull().default('active'),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps(),
  },
  (t) => [
    index('registry_items_wedding_idx').on(t.weddingId, t.sortOrder),
    check('registry_items_target_positive', sql`${t.targetMinor} is null or ${t.targetMinor} > 0`),
  ],
)
