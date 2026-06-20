import { z } from 'zod'

export const aiGenerationKindSchema = z.enum([
  'invitation_text',
  'story',
  'rsvp_questions',
  'website_copy',
  'faq',
  'reminder_message',
])

export const localeSchema = z.enum(['ro', 'en', 'de', 'it', 'fr'])

export const briefSchema = z.object({
  tone: z.string().max(80).optional(),
  lengthHint: z.string().max(80).optional(),
  sectionKey: z.string().max(80).optional(),
  audience: z.string().max(80).optional(),
  freeText: z.string().max(2000).optional(),
})
export type GenerationBriefInput = z.infer<typeof briefSchema>

export const generateContentSchema = z.object({
  weddingId: z.uuid(),
  kind: aiGenerationKindSchema,
  locale: localeSchema,
  brief: briefSchema.default({}),
})

// Queue payload — re-parsed in the worker.
export const aiGenerationJobSchema = z.object({
  generationId: z.uuid(),
  weddingId: z.uuid(),
  kind: aiGenerationKindSchema,
  locale: localeSchema,
  brief: briefSchema,
})
export type AiGenerationJob = z.infer<typeof aiGenerationJobSchema>
