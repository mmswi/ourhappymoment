import 'server-only'
import { and, desc, eq } from 'drizzle-orm'
import { aiGenerations } from '@/features/ai/schema/ai-generations'
import { db } from '@/lib/db/client'

export type AiGenerationRow = typeof aiGenerations.$inferSelect

export const listGenerations = (weddingId: string, limit = 30): Promise<AiGenerationRow[]> =>
  db
    .select()
    .from(aiGenerations)
    .where(eq(aiGenerations.weddingId, weddingId))
    .orderBy(desc(aiGenerations.createdAt))
    .limit(limit)

export const getGeneration = async (
  weddingId: string,
  generationId: string,
): Promise<AiGenerationRow | null> => {
  const rows = await db
    .select()
    .from(aiGenerations)
    .where(and(eq(aiGenerations.id, generationId), eq(aiGenerations.weddingId, weddingId)))
    .limit(1)
  return rows[0] ?? null
}
