import 'server-only'
import { and, eq } from 'drizzle-orm'
import { aiGenerations } from '@/features/ai/schema/ai-generations'
import type { GenerationBriefInput } from '@/features/ai/validation'
import { db } from '@/lib/db/client'

type CreateInput = {
  weddingId: string
  kind: 'invitation_text' | 'story' | 'rsvp_questions' | 'website_copy' | 'faq' | 'reminder_message'
  locale: 'ro' | 'en' | 'de' | 'it' | 'fr'
  brief: GenerationBriefInput
  createdBy: string
}

export const createGenerationRecord = async (input: CreateInput): Promise<string> => {
  const rows = await db
    .insert(aiGenerations)
    .values({
      weddingId: input.weddingId,
      kind: input.kind,
      locale: input.locale,
      params: input.brief,
      status: 'queued',
      createdBy: input.createdBy,
    })
    .returning({ id: aiGenerations.id })
  const id = rows[0]?.id
  if (!id) throw new Error('createGenerationRecord: insert returned no row')
  return id
}

export type GenerationStatusRow = typeof aiGenerations.$inferSelect

export const markGenerating = async (generationId: string): Promise<void> => {
  await db
    .update(aiGenerations)
    .set({ status: 'generating', updatedAt: new Date() })
    .where(eq(aiGenerations.id, generationId))
}

export const markReady = async (input: {
  generationId: string
  output: string
  model: string
  prompt: string
}): Promise<void> => {
  await db
    .update(aiGenerations)
    .set({
      status: 'ready',
      output: input.output,
      model: input.model,
      prompt: input.prompt,
      updatedAt: new Date(),
    })
    .where(eq(aiGenerations.id, input.generationId))
}

export const markFailed = async (generationId: string, error: string): Promise<void> => {
  await db
    .update(aiGenerations)
    .set({ status: 'failed', error, updatedAt: new Date() })
    .where(eq(aiGenerations.id, generationId))
}

export const markApplied = async (weddingId: string, generationId: string): Promise<boolean> => {
  const result = await db
    .update(aiGenerations)
    .set({ status: 'applied', updatedAt: new Date() })
    .where(and(eq(aiGenerations.id, generationId), eq(aiGenerations.weddingId, weddingId)))
    .returning({ id: aiGenerations.id })
  return result.length > 0
}

export const deleteGeneration = async (
  weddingId: string,
  generationId: string,
): Promise<boolean> => {
  const result = await db
    .delete(aiGenerations)
    .where(and(eq(aiGenerations.id, generationId), eq(aiGenerations.weddingId, weddingId)))
    .returning({ id: aiGenerations.id })
  return result.length > 0
}
