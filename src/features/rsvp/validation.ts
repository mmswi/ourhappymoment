import { z } from 'zod'

export const ageBandSchema = z.enum(['adult', 'child'])

const guestResponseSchema = z.object({
  guestId: z.uuid(),
  isAttending: z.boolean(),
  ageBand: ageBandSchema,
  menuId: z.uuid().nullable().default(null),
  dietary: z.string().max(300).optional(),
})

// Token/weddingId/group come from the guest session (resolved server-side), not the payload.
export const submitRsvpSchema = z
  .object({
    decision: z.enum(['accept', 'decline']),
    message: z.string().max(1000).optional(),
    needsAccommodation: z.boolean().default(false),
    needsTransport: z.boolean().default(false),
    guests: z.array(guestResponseSchema).optional(),
  })
  .refine(
    // accept ⇒ at least one attending guest (01 §4). decline ignores the guests array.
    (data) => data.decision === 'decline' || (data.guests?.some((g) => g.isAttending) ?? false),
    { message: 'errors.rsvp.needAttendee', path: ['guests'] },
  )
export type SubmitRsvpInput = z.infer<typeof submitRsvpSchema>

export const reopenRsvpSchema = z.object({
  weddingId: z.uuid(),
  guestGroupId: z.uuid(),
})
