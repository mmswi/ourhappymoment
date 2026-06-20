import { z } from 'zod'

export const tableSchema = z.object({
  weddingId: z.uuid(),
  name: z.string().min(1).max(80),
  shape: z.enum(['round', 'rectangle', 'custom']).default('round'),
  capacity: z.coerce.number().int().min(1).max(50),
  kind: z.enum(['regular', 'couple', 'vip']).default('regular'),
  notes: z.string().max(500).optional(),
})
export type TableInput = z.infer<typeof tableSchema>

export const updateTableSchema = tableSchema.extend({ tableId: z.uuid() })

export const assignSeatSchema = z.object({
  weddingId: z.uuid(),
  guestId: z.uuid(),
  tableId: z.uuid().nullable(),
  seatNumber: z.coerce.number().int().positive().optional(),
})
export type AssignSeatInput = z.infer<typeof assignSeatSchema>
