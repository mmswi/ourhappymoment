import 'server-only'
import { and, asc, eq, or } from 'drizzle-orm'
import { accommodations } from '@/features/accommodation/schema/accommodations'
import { roomAssignments } from '@/features/accommodation/schema/room-assignments'
import { rooms } from '@/features/accommodation/schema/rooms'
import { guests } from '@/features/guests/schema/guests'
import { db } from '@/lib/db/client'

export type AccommodationRow = typeof accommodations.$inferSelect
export type RoomRow = typeof rooms.$inferSelect
export type AssignmentRow = typeof roomAssignments.$inferSelect

export type AccommodationWithRooms = {
  accommodation: AccommodationRow
  rooms: RoomRow[]
  assignments: AssignmentRow[]
}

export const listAccommodations = async (weddingId: string): Promise<AccommodationWithRooms[]> => {
  const [props, roomRows, assignRows] = await Promise.all([
    db
      .select()
      .from(accommodations)
      .where(eq(accommodations.weddingId, weddingId))
      .orderBy(asc(accommodations.name)),
    db.select().from(rooms).where(eq(rooms.weddingId, weddingId)),
    db.select().from(roomAssignments).where(eq(roomAssignments.weddingId, weddingId)),
  ])
  return props.map((accommodation) => ({
    accommodation,
    rooms: roomRows.filter((r) => r.accommodationId === accommodation.id),
    assignments: assignRows.filter((a) => a.accommodationId === accommodation.id),
  }))
}

// The caller guest's effective assignment: a per-guest override wins over the group default.
export const getGuestAccommodation = async (
  weddingId: string,
  guestId: string,
  guestGroupId: string,
): Promise<{ accommodation: AccommodationRow; assignment: AssignmentRow } | null> => {
  const rows = await db
    .select()
    .from(roomAssignments)
    .where(
      and(
        eq(roomAssignments.weddingId, weddingId),
        or(eq(roomAssignments.guestId, guestId), eq(roomAssignments.guestGroupId, guestGroupId)),
      ),
    )
  if (rows.length === 0) return null
  // Override (guestId) wins over the group default.
  const effective = rows.find((r) => r.guestId === guestId) ?? rows[0]
  if (!effective) return null
  const [accommodation] = await db
    .select()
    .from(accommodations)
    .where(eq(accommodations.id, effective.accommodationId))
    .limit(1)
  return accommodation ? { accommodation, assignment: effective } : null
}

// Households that asked for accommodation (rsvp.needs_accommodation) — joined in the page via guests.
export const guestGroupIdOf = async (
  weddingId: string,
  guestId: string,
): Promise<string | null> => {
  const rows = await db
    .select({ guestGroupId: guests.guestGroupId })
    .from(guests)
    .where(and(eq(guests.id, guestId), eq(guests.weddingId, weddingId)))
    .limit(1)
  return rows[0]?.guestGroupId ?? null
}
