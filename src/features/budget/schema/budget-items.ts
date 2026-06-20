import { index, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { budgetCategories } from '@/features/budget/schema/budget-categories'
import { vendors } from '@/features/vendors/schema/vendors'
import { weddings } from '@/features/weddings/schema/weddings'
import { moneyMinor, timestamps } from '@/lib/db/columns'

// Actuals are vendor-derived iff vendor_id is set (the FK encodes the source — no separate flag).
export const budgetItems = pgTable(
  'budget_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    budgetCategoryId: uuid('budget_category_id')
      .notNull()
      .references(() => budgetCategories.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    plannedMinor: moneyMinor('planned_minor'),
    actualMinor: moneyMinor('actual_minor'),
    vendorId: uuid('vendor_id').references(() => vendors.id, { onDelete: 'set null' }),
    notes: text('notes'),
    ...timestamps(),
  },
  (t) => [
    index('budget_items_wedding_idx').on(t.weddingId),
    index('budget_items_category_idx').on(t.budgetCategoryId),
    index('budget_items_vendor_idx').on(t.vendorId),
  ],
)
