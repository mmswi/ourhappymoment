import 'server-only'
import type { AiProvider } from '@/features/ai/providers/ai-provider'
import { anthropicAiProvider } from '@/features/ai/providers/anthropic-ai-provider'
import { serverEnv } from '@/lib/env'

// Dev fallback when no Anthropic key is configured — produces a deterministic placeholder draft so
// the request→queue→ready flow works end-to-end without a key. Real generation needs ANTHROPIC_API_KEY.
const stubAiProvider: AiProvider = {
  generate: async (request) => ({
    ok: true,
    model: 'stub',
    text: `[draft:${request.kind}:${request.locale}] ${request.brief.freeText ?? 'Sample wedding content. Configure ANTHROPIC_API_KEY for real generation.'}`,
  }),
}

export const getAiProvider = (): AiProvider =>
  serverEnv.ANTHROPIC_API_KEY ? anthropicAiProvider : stubAiProvider
