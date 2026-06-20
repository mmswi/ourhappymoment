// Vendor-agnostic AI provider interface (30). Feature code imports THIS, never the SDK. The adapter
// (anthropic-ai-provider) is worker-only. Swapping providers = one new adapter.
export type AiGenerationKind =
  | 'invitation_text'
  | 'story'
  | 'rsvp_questions'
  | 'website_copy'
  | 'faq'
  | 'reminder_message'

export type Locale = 'ro' | 'en' | 'de' | 'it' | 'fr'

export type GenerationBrief = {
  tone?: string
  lengthHint?: string
  sectionKey?: string
  audience?: string
  freeText?: string
}

export type AiGenerationRequest = {
  kind: AiGenerationKind
  locale: Locale
  brief: GenerationBrief
}

export type AiGenerationResult =
  | { ok: true; text: string; model: string }
  | { ok: false; error: string; isRetryable: boolean }

export type AiProvider = {
  generate: (request: AiGenerationRequest) => Promise<AiGenerationResult>
}
