// Transparent statistical attendance baseline (31). PREDICTED ≠ ACTUAL — this never touches the
// actual-count path; it only reads the tally as input. Pure + unit-tested. Priors are documented
// constants so the estimate is explainable and the AI layer (30) is a swappable refinement.

export type PredictionFeatures = {
  invitedGroups: number
  invitedGuests: number
  pendingGroups: number
  attendingGuests: number
  responseRate: number // 0..1
  mealCounts: Record<string, number>
  accommodationRequests: number
}

export type Confidence = 'low' | 'medium' | 'high'

export type PredictionOutput = {
  expectedMin: number
  expectedMax: number
  expectedPoint: number
  noShowProbabilityPercent: number
  confidence: Confidence
  mealEstimates: Record<string, number>
  accommodationEstimate: number
}

// Documented priors (replaceable when historical data / AI refinement lands).
const NO_SHOW_RATE = 0.05 // share of confirmed guests who don't show
const PENDING_ATTEND_RATE = 0.6 // share of pending invitees expected to ultimately attend

const confidenceFor = (responseRate: number): Confidence => {
  if (responseRate >= 0.8) return 'high'
  if (responseRate >= 0.4) return 'medium'
  return 'low'
}

export const computeBaseline = (features: PredictionFeatures): PredictionOutput => {
  const avgGroupSize =
    features.invitedGroups > 0 ? features.invitedGuests / features.invitedGroups : 0
  const pendingHeads = features.pendingGroups * avgGroupSize
  const confirmedAfterNoShow = features.attendingGuests * (1 - NO_SHOW_RATE)

  const expectedPoint = Math.round(confirmedAfterNoShow + pendingHeads * PENDING_ATTEND_RATE)
  const expectedMin = Math.round(confirmedAfterNoShow) // no pending shows up
  const expectedMax = Math.round(features.attendingGuests + pendingHeads) // all pending, no no-shows

  // Scale known meal/accommodation signals to the point estimate (predicted, not actual).
  const scale = features.attendingGuests > 0 ? expectedPoint / features.attendingGuests : 1
  const mealEstimates: Record<string, number> = {}
  for (const [menuId, count] of Object.entries(features.mealCounts)) {
    mealEstimates[menuId] = Math.round(count * scale)
  }

  return {
    expectedMin,
    expectedMax,
    expectedPoint,
    noShowProbabilityPercent: Math.round(NO_SHOW_RATE * 100),
    confidence: confidenceFor(features.responseRate),
    mealEstimates,
    accommodationEstimate: Math.round(features.accommodationRequests * scale),
  }
}
