import { z } from 'zod'

export const sectionTypeSchema = z.enum([
  'hero',
  'story',
  'countdown',
  'event_details',
  'schedule',
  'dress_code',
  'gifts',
  'accommodation',
  'faq',
  'contact',
])
export type SectionType = z.infer<typeof sectionTypeSchema>

// Pragmatic content shape per locale (covers all section types). TODO(18): tighten to a strict
// discriminated union on section type once the editor authors each type's fields.
export const sectionContentSchema = z.object({
  headline: z.string().max(200).optional(),
  subheadline: z.string().max(300).optional(),
  body: z.string().max(5000).optional(),
  text: z.string().max(2000).optional(),
  items: z
    .array(z.object({ label: z.string().max(200), value: z.string().max(500) }))
    .max(50)
    .optional(),
})
export type SectionContent = z.infer<typeof sectionContentSchema>

// Romanian-only product: `ro` is authored; `en` is optional and retained only for legacy/stored
// content (never displayed while en is inactive — see i18n/config ACTIVE_LOCALES).
export const localizedContentSchema = z.object({
  ro: sectionContentSchema,
  en: sectionContentSchema.optional(),
})
export type LocalizedContent = z.infer<typeof localizedContentSchema>

export const saveSectionSchema = z.object({
  weddingId: z.uuid(),
  type: sectionTypeSchema,
  isVisible: z.boolean().default(true),
  content: localizedContentSchema,
})

export const reorderSectionsSchema = z.object({
  weddingId: z.uuid(),
  orderedIds: z.array(z.uuid()),
})

export const publishSiteSchema = z.object({ weddingId: z.uuid() })
