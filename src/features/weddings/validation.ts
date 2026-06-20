import { z } from 'zod'

export const createWeddingSchema = z.object({
  coupleNames: z.string().min(1).max(200),
  eventDate: z.coerce.date().optional(),
  defaultLocale: z.enum(['ro', 'en']).default('ro'),
})
export type CreateWeddingInput = z.infer<typeof createWeddingSchema>

export const inviteMemberSchema = z.object({
  weddingId: z.uuid(),
  email: z.email(),
  role: z.enum(['newlywed', 'planner']),
})
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>
