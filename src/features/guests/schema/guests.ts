import { boolean, index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { guestGroups } from '@/features/guests/schema/guest-groups'
import { menus } from '@/features/menu/schema/menus'
import { tables } from '@/features/tables/schema/tables'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { ageBandEnum } from '@/lib/db/enums'

// An individual. Per-person attendance + choices (menu, dietary, seat). See 01 §3.
// NOTE: table_id (20) and menu_id (17) are plain uuid columns here; their FK constraints are added
// by tasks 20/17 once those tables exist (incremental build order). TODO(review): add FKs in 17/20.
export const guests = pgTable(
  'guests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    guestGroupId: uuid('guest_group_id')
      .notNull()
      .references(() => guestGroups.id, { onDelete: 'cascade' }),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    phone: text('phone'),
    email: text('email'),
    ageBand: ageBandEnum('age_band').notNull().default('adult'),
    isPrimaryContact: boolean('is_primary_contact').notNull().default(false),
    isAttending: boolean('is_attending'), // NULL until the household responds
    tableId: uuid('table_id').references(() => tables.id, { onDelete: 'set null' }), // seating (20)
    seatNumber: integer('seat_number'),
    menuId: uuid('menu_id').references(() => menus.id, { onDelete: 'set null' }), // menu (17)
    dietary: text('dietary'),
    notes: text('notes'),
    ...timestamps(),
  },
  (t) => [
    index('guests_wedding_idx').on(t.weddingId),
    index('guests_group_idx').on(t.guestGroupId),
    index('guests_table_idx').on(t.tableId),
    index('guests_menu_idx').on(t.menuId),
  ],
)
