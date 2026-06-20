import { sql } from 'drizzle-orm'
import { check, date, index, integer, pgTable, uuid } from 'drizzle-orm/pg-core'
import { accommodations } from '@/features/accommodation/schema/accommodations'
import { rooms } from '@/features/accommodation/schema/rooms'
import { guestGroups } from '@/features/guests/schema/guest-groups'
import { guests } from '@/features/guests/schema/guests'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { roomAssignmentStatusEnum } from '@/lib/db/enums'

// Targets a group default XOR a single-guest override (DB-enforced). room_id null = whole property.
// check_in/check_out are calendar dates (hotel nights are days — deliberate exception to 01 §6).
export const roomAssignments = pgTable(
  'room_assignments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    accommodationId: uuid('accommodation_id')
      .notNull()
      .references(() => accommodations.id, { onDelete: 'cascade' }),
    roomId: uuid('room_id').references(() => rooms.id, { onDelete: 'set null' }),
    guestGroupId: uuid('guest_group_id').references(() => guestGroups.id, { onDelete: 'cascade' }),
    guestId: uuid('guest_id').references(() => guests.id, { onDelete: 'cascade' }),
    checkIn: date('check_in'),
    checkOut: date('check_out'),
    occupancy: integer('occupancy').notNull().default(1),
    status: roomAssignmentStatusEnum('status').notNull().default('planned'),
    ...timestamps(),
  },
  (t) => [
    index('room_assignments_wedding_idx').on(t.weddingId),
    index('room_assignments_accommodation_idx').on(t.accommodationId),
    index('room_assignments_room_idx').on(t.roomId),
    index('room_assignments_group_idx').on(t.guestGroupId),
    index('room_assignments_guest_idx').on(t.guestId),
    check(
      'room_assignments_target_xor',
      sql`(${t.guestGroupId} is not null) <> (${t.guestId} is not null)`,
    ),
    check('room_assignments_dates', sql`${t.checkOut} >= ${t.checkIn}`),
  ],
)
