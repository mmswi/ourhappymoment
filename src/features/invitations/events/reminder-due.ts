import { eq } from 'drizzle-orm'
import { reminderRules } from '@/features/invitations/schema/reminder-rules'
import { seedGlobalInvitationTemplates } from '@/features/invitations/server/mutations'
import { resolveAudience } from '@/features/invitations/server/queries'
import { enqueueSend } from '@/features/messaging/server/send'
import { getWeddingBasicsById } from '@/features/weddings/server/queries'
import { issueMagicLink } from '@/lib/auth/magic-link'
import { db } from '@/lib/db/client'
import { subscribe } from '@/lib/events/subscribe'

type Locale = 'ro' | 'en' | 'de' | 'it' | 'fr'

// Fires when a scheduled reminder is due. Audience is resolved AT FIRE TIME so newly-confirmed
// guests are excluded (the rule's audience filter, e.g. pending-only). Idempotent per rule+group.
subscribe('reminder.due', async ({ weddingId, ruleId }) => {
  const [rule] = await db.select().from(reminderRules).where(eq(reminderRules.id, ruleId)).limit(1)
  if (!rule || !rule.isEnabled) return

  await seedGlobalInvitationTemplates()
  const basics = await getWeddingBasicsById(weddingId)
  if (!basics) return

  const recipients = await resolveAudience(weddingId, rule.audience)
  for (const recipient of recipients) {
    const address = rule.channel === 'email' ? recipient.email : recipient.phone
    if (!address) continue
    const link = await issueMagicLink({
      weddingId,
      guestId: recipient.guestId,
      purpose: 'all',
      issuedTo: address,
    })
    if (!link.ok) continue
    await enqueueSend({
      weddingId,
      channel: rule.channel,
      recipient: address,
      templateKey: 'reminder',
      locale: recipient.locale as Locale,
      variables: {
        coupleNames: basics.coupleNames,
        firstName: recipient.firstName,
        magicLink: link.url,
      },
      idempotencyKey: `rem:${ruleId}:${recipient.groupId}:${rule.channel}`,
      guestGroupId: recipient.groupId,
    })
  }
})
