import { index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { tableKindEnum, tableShapeEnum } from '@/lib/db/enums'

// Seating tables. Assignment is guests.table_id (+ optional seat_number), set by this feature.
export const tables = pgTable(
  'tables',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    shape: tableShapeEnum('shape').notNull().default('round'),
    capacity: integer('capacity').notNull().default(8),
    kind: tableKindEnum('kind').notNull().default('regular'),
    positionX: integer('position_x').notNull().default(0),
    positionY: integer('position_y').notNull().default(0),
    rotation: integer('rotation').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
    notes: text('notes'),
    ...timestamps(),
  },
  (t) => [index('tables_wedding_idx').on(t.weddingId)],
)
