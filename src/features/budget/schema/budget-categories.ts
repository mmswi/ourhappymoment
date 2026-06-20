import { index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { weddings } from '@/features/weddings/schema/weddings'
import { currencyColumn, moneyMinor, timestamps } from '@/lib/db/columns'

export const budgetCategories = pgTable(
  'budget_categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    plannedMinor: moneyMinor('planned_minor'), // category target/cap
    currency: currencyColumn(),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps(),
  },
  (t) => [index('budget_categories_wedding_idx').on(t.weddingId)],
)
