import 'server-only'
import { composeSystemPrompt, composeUserPrompt } from '@/features/ai/domain/prompt'
import { redact } from '@/features/ai/domain/redact'
import { getAiProvider } from '@/features/ai/providers/get-ai-provider'
import { markFailed, markGenerating, markReady } from '@/features/ai/server/mutations'
import { getGeneration } from '@/features/ai/server/queries'
import { aiGenerationJobSchema } from '@/features/ai/validation'
import { emit } from '@/lib/events/emit'
import { defineJob } from '@/lib/queue/define-job'

// Idempotent generation pipeline (30 §jobs). Idempotency key = generationId: a re-run of an already
// finished row is a no-op (no second Claude call). Worker-only.
export const aiGenerateJob = defineJob({
  queue: 'ai',
  name: 'ai.generate',
  schema: aiGenerationJobSchema,
  handler: async (payload) => {
    const existing = await getGeneration(payload.weddingId, payload.generationId)
    if (!existing) return
    const alreadyDone =
      existing.status === 'ready' || existing.status === 'applied' || existing.status === 'failed'
    if (alreadyDone) return

    await markGenerating(payload.generationId)

    const provider = getAiProvider()
    const result = await provider.generate({
      kind: payload.kind,
      locale: payload.locale,
      brief: payload.brief,
    })

    // Persist the composed prompt REDACTED (13) — never raw secrets/PII.
    const composedPrompt = redact(
      `${composeSystemPrompt(payload.kind, payload.locale)}\n\n${composeUserPrompt(payload.brief)}`,
    )

    if (result.ok) {
      await markReady({
        generationId: payload.generationId,
        output: result.text,
        model: result.model,
        prompt: composedPrompt,
      })
      await emit('ai.generation_completed', {
        weddingId: payload.weddingId,
        generationId: payload.generationId,
      })
      return
    }

    if (result.isRetryable) {
      // Throw so BullMQ retries with backoff (status stays generating).
      throw new Error(`retryable AI failure: ${result.error}`)
    }

    await markFailed(payload.generationId, result.error)
    await emit('ai.generation_completed', {
      weddingId: payload.weddingId,
      generationId: payload.generationId,
    })
  },
})
