'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import {
  createCampaign,
  seedGlobalInvitationTemplates,
} from '@/features/invitations/server/mutations'
import { resolveAudience } from '@/features/invitations/server/queries'
import { audienceSchema } from '@/features/invitations/validation'
import { enqueueSend } from '@/features/messaging/server/send'
import { getWeddingBasicsById } from '@/features/weddings/server/queries'
import { authorizeMember } from '@/lib/auth/access'
import { getPrincipal } from '@/lib/auth/session'
import { serverEnv } from '@/lib/env'
import { withAction } from '@/lib/observability/action-wrapper'
import { type ActionResult, invalid, notFound, ok, unauthorized } from '@/lib/observability/result'

type Locale = 'ro' | 'en' | 'de' | 'it' | 'fr'

const sendSaveTheDateSchema = z.object({
  weddingId: z.uuid(),
  channel: z.enum(['whatsapp', 'email']),
  audience: audienceSchema.default({ scope: 'all' }),
})

// Reuses 19's campaign + audience and 09's send primitive. Pre-RSVP: no magic link — the template
// link points at the public save-the-date landing (carrying the group invitation_code).
export const sendSaveTheDateAction = async (
  raw: unknown,
): Promise<ActionResult<{ campaignId: string; sent: number }>> =>
  withAction('saveTheDate.send', async () => {
    const parsed = sendSaveTheDateSchema.safeParse(raw)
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
      type: 'save_the_date',
      channel: parsed.data.channel,
      templateKey: 'save_the_date',
      audience: parsed.data.audience,
      createdBy: principal.userId,
    })

    const recipients = await resolveAudience(parsed.data.weddingId, parsed.data.audience)
    let sent = 0
    for (const recipient of recipients) {
      const address = parsed.data.channel === 'email' ? recipient.email : recipient.phone
      if (!address) continue
      const landingUrl = `${serverEnv.NEXT_PUBLIC_APP_URL}/${basics.slug}/save-the-date`
      await enqueueSend({
        weddingId: parsed.data.weddingId,
        channel: parsed.data.channel,
        recipient: address,
        templateKey: 'save_the_date',
        locale: recipient.locale as Locale,
        variables: {
          coupleNames: basics.coupleNames,
          firstName: recipient.firstName,
          magicLink: landingUrl, // landing URL (no magic-link token pre-RSVP)
        },
        idempotencyKey: `std:${campaign.id}:${recipient.groupId}:${parsed.data.channel}`,
        guestGroupId: recipient.groupId,
        campaignId: campaign.id,
        notify: 'savethedate.sent',
      })
      sent += 1
    }
    revalidatePath(`/weddings/${parsed.data.weddingId}/invitations`)
    return ok({ campaignId: campaign.id, sent })
  })
