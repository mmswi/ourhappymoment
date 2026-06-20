import 'server-only'
import { and, eq, isNull } from 'drizzle-orm'
import { messageTemplates } from '@/features/messaging/schema/message-templates'
import { messages } from '@/features/messaging/schema/messages'
import { db } from '@/lib/db/client'

type Channel = 'whatsapp' | 'email'
type Locale = 'ro' | 'en' | 'de' | 'it' | 'fr'

export type TemplateRow = typeof messageTemplates.$inferSelect

type GetTemplateInput = {
  weddingId: string
  key: string
  locale: Locale
  channel: Channel
}

// Resolve the best template: wedding-specific → global default → base-locale ('en') fallback.
export const getTemplate = async ({
  weddingId,
  key,
  locale,
  channel,
}: GetTemplateInput): Promise<TemplateRow | null> => {
  const weddingSpecific = await db
    .select()
    .from(messageTemplates)
    .where(
      and(
        eq(messageTemplates.weddingId, weddingId),
        eq(messageTemplates.key, key),
        eq(messageTemplates.locale, locale),
        eq(messageTemplates.channel, channel),
      ),
    )
    .limit(1)
  if (weddingSpecific[0]) return weddingSpecific[0]

  const globalSameLocale = await db
    .select()
    .from(messageTemplates)
    .where(
      and(
        isNull(messageTemplates.weddingId),
        eq(messageTemplates.key, key),
        eq(messageTemplates.locale, locale),
        eq(messageTemplates.channel, channel),
      ),
    )
    .limit(1)
  if (globalSameLocale[0]) return globalSameLocale[0]

  const globalBaseLocale = await db
    .select()
    .from(messageTemplates)
    .where(
      and(
        isNull(messageTemplates.weddingId),
        eq(messageTemplates.key, key),
        eq(messageTemplates.locale, 'en'),
        eq(messageTemplates.channel, channel),
      ),
    )
    .limit(1)
  return globalBaseLocale[0] ?? null
}

export const countSentMessages = async (weddingId: string): Promise<number> => {
  const rows = await db
    .select({ status: messages.status })
    .from(messages)
    .where(eq(messages.weddingId, weddingId))
  return rows.filter((r) => r.status === 'sent' || r.status === 'delivered').length
}

export const listMessages = async (weddingId: string, campaignId?: string) => {
  const condition = campaignId
    ? and(eq(messages.weddingId, weddingId), eq(messages.campaignId, campaignId))
    : eq(messages.weddingId, weddingId)
  return db.select().from(messages).where(condition)
}
