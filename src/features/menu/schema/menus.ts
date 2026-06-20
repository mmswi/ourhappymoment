import { boolean, index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { menuKindEnum } from '@/lib/db/enums'

// Wedding menus. Selection is guests.menu_id (set during RSVP, 16). Meal counts come from the
// shared tally (01 §5) — never re-derived here.
export const menus = pgTable(
  'menus',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    kind: menuKindEnum('kind').notNull().default('standard'),
    description: text('description'),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps(),
  },
  (t) => [index('menus_wedding_idx').on(t.weddingId)],
)
