import 'server-only'
import { and, eq } from 'drizzle-orm'
import { messageTemplates } from '@/features/messaging/schema/message-templates'
import { messages } from '@/features/messaging/schema/messages'
import type { UpsertTemplateInput } from '@/features/messaging/validation'
import { db } from '@/lib/db/client'

export type MessageRow = typeof messages.$inferSelect

export const upsertTemplate = async (input: UpsertTemplateInput): Promise<void> => {
  await db
    .insert(messageTemplates)
    .values(input)
    .onConflictDoUpdate({
      target: [
        messageTemplates.weddingId,
        messageTemplates.key,
        messageTemplates.locale,
        messageTemplates.channel,
      ],
      set: { subject: input.subject, body: input.body, updatedAt: new Date() },
    })
}

type RecordQueuedInput = {
  weddingId: string
  channel: 'whatsapp' | 'email'
  provider: string
  idempotencyKey: string
  campaignId?: string
  guestGroupId?: string
  guestId?: string
}

// Insert (or fetch existing) the delivery row for this idempotency key. The unique (weddingId,
// idempotencyKey) index makes re-enqueue return the SAME row — the single-send guard.
export const recordQueuedMessage = async (input: RecordQueuedInput): Promise<MessageRow> => {
  await db
    .insert(messages)
    .values({ ...input, status: 'queued' })
    .onConflictDoNothing({ target: [messages.weddingId, messages.idempotencyKey] })
  const rows = await db
    .select()
    .from(messages)
    .where(
      and(
        eq(messages.weddingId, input.weddingId),
        eq(messages.idempotencyKey, input.idempotencyKey),
      ),
    )
    .limit(1)
  const row = rows[0]
  if (!row) throw new Error('recordQueuedMessage: row not found after upsert')
  return row
}

type UpdateStatusInput = {
  status: 'queued' | 'sent' | 'delivered' | 'failed' | 'bounced'
  providerMessageId?: string
  error?: string
  sentAt?: Date
  deliveredAt?: Date
}

export const updateMessageStatus = async (id: string, patch: UpdateStatusInput): Promise<void> => {
  await db
    .update(messages)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(messages.id, id))
}

// Webhook path: flip status by provider message id (idempotent — same event twice → one update).
export const updateMessageStatusByProviderId = async (
  providerMessageId: string,
  patch: UpdateStatusInput,
): Promise<void> => {
  await db
    .update(messages)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(messages.providerMessageId, providerMessageId))
}
