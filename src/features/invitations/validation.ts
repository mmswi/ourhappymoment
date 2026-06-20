import { z } from 'zod'

export const audienceSchema = z.object({ scope: z.enum(['all', 'pending', 'confirmed']) })
export type Audience = z.infer<typeof audienceSchema>

export const sendInvitationsSchema = z.object({
  weddingId: z.uuid(),
  channel: z.enum(['whatsapp', 'email']),
  audience: audienceSchema.default({ scope: 'all' }),
  templateKey: z.string().min(1).default('invitation'),
})
export type SendInvitationsInput = z.infer<typeof sendInvitationsSchema>

export const reminderRuleSchema = z
  .object({
    offsetDays: z.coerce.number().int().positive().optional(),
    absoluteAt: z.coerce.date().optional(),
    channel: z.enum(['whatsapp', 'email']),
    audience: audienceSchema,
    isEnabled: z.boolean().default(true),
  })
  .refine((r) => (r.offsetDays !== undefined) !== (r.absoluteAt !== undefined), {
    message: 'errors.invitations.offsetXorAbsolute',
    path: ['offsetDays'],
  })

export const saveReminderRulesSchema = z.object({
  weddingId: z.uuid(),
  rules: z.array(reminderRuleSchema),
})
