import { z } from 'zod'

export const localeSchema = z.enum(['ro', 'en', 'de', 'it', 'fr'])
export const channelSchema = z.enum(['whatsapp', 'email'])

// The send-pipeline job payload (validated in the worker before any provider call).
export const sendMessageJobSchema = z.object({
  weddingId: z.uuid(),
  channel: channelSchema,
  recipient: z.string().min(1),
  templateKey: z.string().min(1),
  locale: localeSchema,
  variables: z.record(z.string(), z.string()),
  idempotencyKey: z.string().min(1),
  campaignId: z.uuid().optional(),
  guestGroupId: z.uuid().optional(),
  guestId: z.uuid().optional(),
  notify: z.enum(['invitation.sent', 'reminder.sent', 'savethedate.sent']).optional(),
})
export type SendMessageInput = z.infer<typeof sendMessageJobSchema>

export const upsertTemplateSchema = z.object({
  weddingId: z.uuid().nullable(),
  key: z.string().min(1),
  locale: localeSchema,
  channel: channelSchema,
  subject: z.string().optional(),
  body: z.string().min(1),
})
export type UpsertTemplateInput = z.infer<typeof upsertTemplateSchema>
