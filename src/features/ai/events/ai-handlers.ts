import { aiGenerateJob } from '@/features/ai/jobs/generate'
import { getGeneration } from '@/features/ai/server/queries'
import { briefSchema } from '@/features/ai/validation'
import { subscribe } from '@/lib/events/subscribe'

// Request → enqueue the ai.generate job on the specialized queue (heavy/external work off the request,
// 00 §4). The handler loads the queued row for the full brief, then enqueues with generationId as the
// BullMQ jobId so a duplicate event can't double-generate.
subscribe('ai.generation_requested', async ({ weddingId, generationId }) => {
  const generation = await getGeneration(weddingId, generationId)
  if (!generation) return
  await aiGenerateJob.enqueue(
    {
      generationId,
      weddingId,
      kind: generation.kind,
      locale: generation.locale,
      brief: briefSchema.parse(generation.params ?? {}),
    },
    { jobId: `ai-generate:${generationId}` },
  )
})

// Completed → notify the requester (in-app). TODO(30): optional email via 09 messaging.
subscribe('ai.generation_completed', async () => {
  // No-op for now; the inbox revalidates on the request side.
})
