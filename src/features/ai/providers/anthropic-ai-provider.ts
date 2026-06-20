import 'server-only'
import Anthropic from '@anthropic-ai/sdk'
import { composeSystemPrompt, composeUserPrompt, isLongFormKind } from '@/features/ai/domain/prompt'
import type { AiProvider } from '@/features/ai/providers/ai-provider'

// D5: Anthropic Claude. Worker-only. Latest Opus for long-form, latest Sonnet for short copy.
const LONG_FORM_MODEL = 'claude-opus-4-8'
const SHORT_FORM_MODEL = 'claude-sonnet-4-6'

export const anthropicAiProvider: AiProvider = {
  generate: async (request) => {
    const model = isLongFormKind(request.kind) ? LONG_FORM_MODEL : SHORT_FORM_MODEL
    try {
      const client = new Anthropic() // reads ANTHROPIC_API_KEY from env
      const response = await client.messages.create(
        {
          model,
          max_tokens: 4000,
          thinking: { type: 'adaptive' },
          system: composeSystemPrompt(request.kind, request.locale),
          messages: [{ role: 'user', content: composeUserPrompt(request.brief) }],
        },
        { timeout: 60_000 },
      )
      if (response.stop_reason === 'refusal') {
        return { ok: false, error: 'errors.ai.refused', isRetryable: false }
      }
      const text = response.content
        .filter((block): block is Anthropic.TextBlock => block.type === 'text')
        .map((block) => block.text)
        .join('\n')
        .trim()
      if (!text) return { ok: false, error: 'errors.ai.empty', isRetryable: true }
      return { ok: true, text, model: response.model }
    } catch (error) {
      const status = error instanceof Anthropic.APIError ? error.status : undefined
      const isRetryable = status === 429 || (typeof status === 'number' && status >= 500)
      return { ok: false, error: 'errors.ai.providerError', isRetryable }
    }
  },
}
