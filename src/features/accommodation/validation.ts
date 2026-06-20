import { z } from 'zod'

export const accommodationSchema = z.object({
  weddingId: z.uuid(),
  name: z.string().min(1).max(160),
  type: z.enum(['hotel', 'airbnb', 'guest_house', 'apartment']).default('hotel'),
  address: z.string().max(300).optional(),
  lat: z.coerce.number().optional(),
  lng: z.coerce.number().optional(),
  contactPhone: z.string().max(40).optional(),
  capacity: z.coerce.number().int().positive().optional(),
  checkInInstructions: z.string().max(1000).optional(),
})
export type AccommodationInput = z.infer<typeof accommodationSchema>

export const roomSchema = z.object({
  weddingId: z.uuid(),
  accommodationId: z.uuid(),
  name: z.string().min(1).max(120),
  capacity: z.coerce.number().int().min(1).max(50),
  notes: z.string().max(500).optional(),
})
export type RoomInput = z.infer<typeof roomSchema>

const assignBase = {
  weddingId: z.uuid(),
  accommodationId: z.uuid(),
  roomId: z.uuid().nullable().default(null),
  checkIn: z.string().optional(),
  checkOut: z.string().optional(),
  occupancy: z.coerce.number().int().min(1).default(1),
}

// Discriminated union mirrors the DB XOR — an invalid target can't be expressed.
export const assignRoomSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('group'), guestGroupId: z.uuid(), ...assignBase }),
  z.object({ kind: z.literal('guest'), guestId: z.uuid(), ...assignBase }),
])
export type AssignRoomInput = z.infer<typeof assignRoomSchema>
