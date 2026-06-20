import 'server-only'
import { and, eq } from 'drizzle-orm'
import { isWithinCapacity, roomOccupancy } from '@/features/accommodation/domain/occupancy'
import { accommodations } from '@/features/accommodation/schema/accommodations'
import { roomAssignments } from '@/features/accommodation/schema/room-assignments'
import { rooms } from '@/features/accommodation/schema/rooms'
import type {
  AccommodationInput,
  AssignRoomInput,
  RoomInput,
} from '@/features/accommodation/validation'
import { db, withTransaction } from '@/lib/db/client'

export type AccommodationRow = typeof accommodations.$inferSelect

export const createAccommodation = async (input: AccommodationInput): Promise<AccommodationRow> => {
  const rows = await db.insert(accommodations).values(input).returning()
  const row = rows[0]
  if (!row) throw new Error('createAccommodation: insert returned no row')
  return row
}

export const deleteAccommodation = async (weddingId: string, id: string): Promise<boolean> => {
  const result = await db
    .delete(accommodations)
    .where(and(eq(accommodations.id, id), eq(accommodations.weddingId, weddingId)))
    .returning({ id: accommodations.id })
  return result.length > 0
}

export const createRoom = async (input: RoomInput): Promise<string> => {
  // Same-wedding: the accommodation must belong to this wedding.
  const [acc] = await db
    .select({ id: accommodations.id })
    .from(accommodations)
    .where(
      and(
        eq(accommodations.id, input.accommodationId),
        eq(accommodations.weddingId, input.weddingId),
      ),
    )
    .limit(1)
  if (!acc) throw new Error('createRoom: accommodation not in wedding')
  const rows = await db.insert(rooms).values(input).returning({ id: rooms.id })
  const id = rows[0]?.id
  if (!id) throw new Error('createRoom: insert returned no row')
  return id
}

type AssignResult = { ok: true; id: string } | { ok: false; reason: 'not_found' | 'over_capacity' }

export const assignRoom = async (input: AssignRoomInput): Promise<AssignResult> => {
  return withTransaction(async (tx) => {
    const [acc] = await tx
      .select({ id: accommodations.id })
      .from(accommodations)
      .where(
        and(
          eq(accommodations.id, input.accommodationId),
          eq(accommodations.weddingId, input.weddingId),
        ),
      )
      .limit(1)
    if (!acc) return { ok: false as const, reason: 'not_found' as const }

    if (input.roomId) {
      const [room] = await tx
        .select({ id: rooms.id, capacity: rooms.capacity })
        .from(rooms)
        .where(and(eq(rooms.id, input.roomId), eq(rooms.weddingId, input.weddingId)))
        .limit(1)
      if (!room) return { ok: false as const, reason: 'not_found' as const }
      const existing = await tx
        .select({
          roomId: roomAssignments.roomId,
          accommodationId: roomAssignments.accommodationId,
          occupancy: roomAssignments.occupancy,
          guestGroupId: roomAssignments.guestGroupId,
          guestId: roomAssignments.guestId,
        })
        .from(roomAssignments)
        .where(eq(roomAssignments.weddingId, input.weddingId))
      const current = roomOccupancy(
        input.roomId,
        existing.map((a) => ({
          roomId: a.roomId,
          accommodationId: a.accommodationId,
          occupancy: a.occupancy,
          guestGroupId: a.guestGroupId,
          overrideGroupId: a.guestId ? a.guestGroupId : null,
        })),
      )
      if (!isWithinCapacity(current, room.capacity, input.occupancy)) {
        return { ok: false as const, reason: 'over_capacity' as const }
      }
    }

    const rows = await tx
      .insert(roomAssignments)
      .values({
        weddingId: input.weddingId,
        accommodationId: input.accommodationId,
        roomId: input.roomId,
        guestGroupId: input.kind === 'group' ? input.guestGroupId : null,
        guestId: input.kind === 'guest' ? input.guestId : null,
        checkIn: input.checkIn ?? null,
        checkOut: input.checkOut ?? null,
        occupancy: input.occupancy,
      })
      .returning({ id: roomAssignments.id })
    const id = rows[0]?.id
    if (!id) throw new Error('assignRoom: insert returned no row')
    return { ok: true as const, id }
  })
}

export const unassign = async (weddingId: string, assignmentId: string): Promise<boolean> => {
  const result = await db
    .delete(roomAssignments)
    .where(and(eq(roomAssignments.id, assignmentId), eq(roomAssignments.weddingId, weddingId)))
    .returning({ id: roomAssignments.id })
  return result.length > 0
}
