import { computeAndStorePrediction } from '@/features/ai-prediction/server/predict'
import { subscribe } from '@/lib/events/subscribe'

// Refresh the (baseline) prediction when RSVPs change. Reads a fresh tally, so ordering against the
// rsvp cache-invalidation handler doesn't matter. TODO(31): debounce/coalesce bursts via a deferred
// job; today the baseline recompute is cheap enough to run inline per change.
const refresh = async ({ weddingId }: { weddingId: string }): Promise<void> => {
  await computeAndStorePrediction(weddingId)
}

subscribe('rsvp.submitted', refresh)
subscribe('rsvp.updated', refresh)
