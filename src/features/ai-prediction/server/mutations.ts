import 'server-only'
import type { PredictionOutput } from '@/features/ai-prediction/domain/baseline'
import { attendancePredictions } from '@/features/ai-prediction/schema/attendance-predictions'
import { db } from '@/lib/db/client'

type SaveInput = PredictionOutput & {
  weddingId: string
  model: string
  inputs: Record<string, unknown>
}

export const savePrediction = async (input: SaveInput): Promise<void> => {
  await db.insert(attendancePredictions).values({
    weddingId: input.weddingId,
    expectedMin: input.expectedMin,
    expectedMax: input.expectedMax,
    expectedPoint: input.expectedPoint,
    noShowProbabilityPercent: input.noShowProbabilityPercent,
    confidence: input.confidence,
    mealEstimates: input.mealEstimates,
    accommodationEstimate: input.accommodationEstimate,
    model: input.model,
    inputs: input.inputs,
  })
}
