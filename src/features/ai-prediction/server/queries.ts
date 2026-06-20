import 'server-only'
import { desc, eq } from 'drizzle-orm'
import { attendancePredictions } from '@/features/ai-prediction/schema/attendance-predictions'
import { db } from '@/lib/db/client'

export type PredictionRow = typeof attendancePredictions.$inferSelect

// Latest prediction for the wedding (separate from actual-count keys, 31). TODO(31): cache under
// cache:analytics:<weddingId>:prediction (a prediction key, never an actual-count key).
export const getLatestPrediction = async (weddingId: string): Promise<PredictionRow | null> => {
  const rows = await db
    .select()
    .from(attendancePredictions)
    .where(eq(attendancePredictions.weddingId, weddingId))
    .orderBy(desc(attendancePredictions.computedAt))
    .limit(1)
  return rows[0] ?? null
}
