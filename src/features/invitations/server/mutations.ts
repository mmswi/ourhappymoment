import 'server-only'
import { eq } from 'drizzle-orm'
import { campaigns } from '@/features/invitations/schema/campaigns'
import { reminderRules } from '@/features/invitations/schema/reminder-rules'
import type { Audience } from '@/features/invitations/validation'
import { upsertTemplate } from '@/features/messaging/server/mutations'
import { db } from '@/lib/db/client'

export type CampaignRow = typeof campaigns.$inferSelect

type CreateCampaignInput = {
  weddingId: string
  type: 'save_the_date' | 'invitation' | 'reminder' | 'custom'
  channel: 'whatsapp' | 'email'
  templateKey: string
  audience: Audience
  createdBy: string
}

export const createCampaign = async (input: CreateCampaignInput): Promise<CampaignRow> => {
  const rows = await db
    .insert(campaigns)
    .values({ ...input, status: 'sending' })
    .returning()
  const row = rows[0]
  if (!row) throw new Error('createCampaign: insert returned no row')
  return row
}

export const setCampaignStatus = async (campaignId: string, status: string): Promise<void> => {
  await db
    .update(campaigns)
    .set({ status, updatedAt: new Date() })
    .where(eq(campaigns.id, campaignId))
}

type RuleInput = {
  offsetDays?: number
  absoluteAt?: Date
  channel: 'whatsapp' | 'email'
  audience: Audience
  isEnabled: boolean
}

// Replace the wedding's reminder rules wholesale (simple + idempotent for the editor).
export const replaceReminderRules = async (
  weddingId: string,
  rules: RuleInput[],
): Promise<void> => {
  await db.delete(reminderRules).where(eq(reminderRules.weddingId, weddingId))
  if (rules.length > 0) {
    await db.insert(reminderRules).values(rules.map((r) => ({ ...r, weddingId })))
  }
}

// Idempotent global default templates so the dev email path renders (TODO(19): move to a seed/migration).
export const seedGlobalInvitationTemplates = async (): Promise<void> => {
  const bodies = {
    ro: 'Salut {{firstName}}! {{coupleNames}} te invită. Confirmă aici: {{magicLink}}',
    en: 'Hi {{firstName}}! {{coupleNames}} invite you. RSVP here: {{magicLink}}',
  }
  const reminders = {
    ro: 'Salut {{firstName}}, te rugăm să confirmi prezența: {{magicLink}}',
    en: 'Hi {{firstName}}, please confirm your attendance: {{magicLink}}',
  }
  const saveTheDate = {
    ro: 'Salut {{firstName}}! {{coupleNames}} se căsătoresc. Rezervă data: {{magicLink}}',
    en: 'Hi {{firstName}}! {{coupleNames}} are getting married. Save the date: {{magicLink}}',
  }
  for (const locale of ['ro', 'en'] as const) {
    await upsertTemplate({
      weddingId: null,
      key: 'save_the_date',
      locale,
      channel: 'email',
      subject: locale === 'ro' ? 'Save the date' : 'Save the date',
      body: saveTheDate[locale],
    })
    await upsertTemplate({
      weddingId: null,
      key: 'invitation',
      locale,
      channel: 'email',
      subject: locale === 'ro' ? 'Invitație' : 'Invitation',
      body: bodies[locale],
    })
    await upsertTemplate({
      weddingId: null,
      key: 'reminder',
      locale,
      channel: 'email',
      subject: locale === 'ro' ? 'Reminder' : 'Reminder',
      body: reminders[locale],
    })
  }
}
