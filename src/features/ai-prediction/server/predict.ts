import 'server-only'
import { computeBaseline, type PredictionFeatures } from '@/features/ai-prediction/domain/baseline'
import { savePrediction } from '@/features/ai-prediction/server/mutations'
import { loadTallyData } from '@/features/rsvp/server/queries'

// Shared compute path for the action and the rsvp-refresh handler. Reads a FRESH tally (not the
// cached one) so it's correct regardless of cache-invalidation ordering. Baseline only here; an AI
// refinement (30's AiProvider) is the swappable upgrade (TODO 31).
export const computeAndStorePrediction = async (weddingId: string): Promise<void> => {
  const tally = await loadTallyData(weddingId)
  const features: PredictionFeatures = {
    invitedGroups: tally.invitedGroups,
    invitedGuests: tally.invitedGuests,
    pendingGroups: tally.pendingGroups,
    attendingGuests: tally.attendingGuests,
    responseRate: tally.responseRate,
    mealCounts: tally.mealCounts,
    accommodationRequests: tally.accommodationRequests,
  }
  const output = computeBaseline(features)
  await savePrediction({ weddingId, model: 'baseline', inputs: features, ...output })
}
