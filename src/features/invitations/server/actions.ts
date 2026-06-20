'use server'

import { revalidatePath } from 'next/cache'
import {
  createCampaign,
  replaceReminderRules,
  seedGlobalInvitationTemplates,
  setCampaignStatus,
} from '@/features/invitations/server/mutations'
import { resolveAudience } from '@/features/invitations/server/queries'
import { scheduleReminders } from '@/features/invitations/server/scheduler'
import { saveReminderRulesSchema, sendInvitationsSchema } from '@/features/invitations/validation'
import { enqueueSend } from '@/features/messaging/server/send'
import { getWeddingBasicsById } from '@/features/weddings/server/queries'
import { authorizeMember } from '@/lib/auth/access'
import { issueMagicLink } from '@/lib/auth/magic-link'
import { getPrincipal } from '@/lib/auth/session'
import { emit } from '@/lib/events/emit'
import { withAction } from '@/lib/observability/action-wrapper'
import { type ActionResult, invalid, notFound, ok, unauthorized } from '@/lib/observability/result'

type Locale = 'ro' | 'en' | 'de' | 'it' | 'fr'

export const sendInvitationsAction = async (
  raw: unknown,
): Promise<ActionResult<{ campaignId: string; sent: number }>> =>
  withAction('invitations.send', async () => {
    const parsed = sendInvitationsSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'guest.manage')
    if (!access.ok) return access.error
    const principal = await getPrincipal()
    if (principal.type !== 'user') return unauthorized()

    await seedGlobalInvitationTemplates()
    const basics = await getWeddingBasicsById(parsed.data.weddingId)
    if (!basics) return notFound()

    const campaign = await createCampaign({
      weddingId: parsed.data.weddingId,
      type: 'invitation',
      channel: parsed.data.channel,
      templateKey: parsed.data.templateKey,
      audience: parsed.data.audience,
      createdBy: principal.userId,
    })

    const recipients = await resolveAudience(parsed.data.weddingId, parsed.data.audience)
    let sent = 0
    for (const recipient of recipients) {
      const address = parsed.data.channel === 'email' ? recipient.email : recipient.phone
      if (!address) continue
      const link = await issueMagicLink({
        weddingId: parsed.data.weddingId,
        guestId: recipient.guestId,
        purpose: 'all',
        issuedTo: address,
      })
      if (!link.ok) continue // rate-limited — skip this recipient (retry later)
      await enqueueSend({
        weddingId: parsed.data.weddingId,
        channel: parsed.data.channel,
        recipient: address,
        templateKey: parsed.data.templateKey,
        locale: recipient.locale as Locale,
        variables: {
          coupleNames: basics.coupleNames,
          firstName: recipient.firstName,
          magicLink: link.url,
        },
        idempotencyKey: `inv:${campaign.id}:${recipient.groupId}:${parsed.data.channel}`,
        guestGroupId: recipient.groupId,
        notify: 'invitation.sent',
      })
      await emit('guest.invited', {
        weddingId: parsed.data.weddingId,
        guestGroupId: recipient.groupId,
      })
      sent += 1
    }

    await setCampaignStatus(campaign.id, 'sent')
    revalidatePath(`/weddings/${parsed.data.weddingId}/invitations`)
    return ok({ campaignId: campaign.id, sent })
  })

export const saveReminderRulesAction = async (
  raw: unknown,
): Promise<ActionResult<{ saved: true }>> =>
  withAction('invitations.saveRules', async () => {
    const parsed = saveReminderRulesSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'guest.manage')
    if (!access.ok) return access.error

    await replaceReminderRules(parsed.data.weddingId, parsed.data.rules)
    await scheduleReminders(parsed.data.weddingId)
    revalidatePath(`/weddings/${parsed.data.weddingId}/invitations`)
    return ok({ saved: true })
  })
