import 'server-only'
import { metaWhatsAppProvider } from '@/features/messaging/providers/meta-whatsapp'
import { resendEmailProvider } from '@/features/messaging/providers/resend-email'
import type { SendResult } from '@/features/messaging/providers/types'
import { recordQueuedMessage, updateMessageStatus } from '@/features/messaging/server/mutations'
import { getTemplate } from '@/features/messaging/server/queries'
import { renderTemplate } from '@/features/messaging/server/render'
import { type SendMessageInput, sendMessageJobSchema } from '@/features/messaging/validation'
import { emit } from '@/lib/events/emit'
import { defineJob } from '@/lib/queue/define-job'
import { rateLimit } from '@/lib/redis/rate-limit'

const emitNotify = async (payload: SendMessageInput): Promise<void> => {
  if (payload.notify === 'invitation.sent' && payload.guestGroupId) {
    await emit('invitation.sent', {
      weddingId: payload.weddingId,
      guestGroupId: payload.guestGroupId,
      channel: payload.channel,
    })
  } else if (payload.notify === 'reminder.sent' && payload.campaignId) {
    await emit('reminder.sent', { weddingId: payload.weddingId, campaignId: payload.campaignId })
  } else if (payload.notify === 'savethedate.sent' && payload.campaignId) {
    await emit('savethedate.sent', { weddingId: payload.weddingId, campaignId: payload.campaignId })
  }
}

// The single, idempotent, throttled, tracked send pipeline (09 §6). Worker-only.
export const sendMessageJob = defineJob({
  queue: 'messaging',
  name: 'message.send',
  schema: sendMessageJobSchema,
  handler: async (payload) => {
    const isEmail = payload.channel === 'email'
    const provider = isEmail ? resendEmailProvider : metaWhatsAppProvider

    // Idempotency: the unique (weddingId, idempotencyKey) row. If already sent, stop.
    const row = await recordQueuedMessage({
      weddingId: payload.weddingId,
      channel: payload.channel,
      provider: provider.name,
      idempotencyKey: payload.idempotencyKey,
      campaignId: payload.campaignId,
      guestGroupId: payload.guestGroupId,
      guestId: payload.guestId,
    })
    const alreadyHandled = row.status === 'sent' || row.status === 'delivered'
    if (alreadyHandled) return

    // Throttle per provider. TODO(review): re-enqueue with delay instead of throwing to retry.
    const throttle = await rateLimit({
      action: `provider-${provider.name}`,
      key: payload.weddingId,
      limit: 600,
      windowSeconds: 60,
    })
    if (!throttle.ok) throw new Error('provider throttle exceeded')

    let result: SendResult
    if (isEmail) {
      const template = await getTemplate({
        weddingId: payload.weddingId,
        key: payload.templateKey,
        locale: payload.locale,
        channel: 'email',
      })
      if (!template) {
        await updateMessageStatus(row.id, { status: 'failed', error: 'template_missing' })
        return
      }
      const rendered = renderTemplate({
        subject: template.subject,
        body: template.body,
        variables: payload.variables,
      })
      // TODO(review): separate html vs text bodies (template currently holds one body field).
      result = await resendEmailProvider.send({
        to: payload.recipient,
        subject: rendered.subject ?? '',
        html: rendered.body,
        text: rendered.body,
      })
    } else {
      // WhatsApp: templateKey is the pre-approved Meta template name (D10).
      result = await metaWhatsAppProvider.sendTemplate({
        to: payload.recipient,
        templateName: payload.templateKey,
        locale: payload.locale,
        variables: payload.variables,
      })
    }

    if (result.ok) {
      await updateMessageStatus(row.id, {
        status: 'sent',
        providerMessageId: result.providerMessageId,
        sentAt: new Date(),
      })
      await emitNotify(payload)
      return
    }
    if (result.isRetryable) {
      await updateMessageStatus(row.id, { status: 'queued', error: result.error })
      throw new Error(`retryable send failure: ${result.error}`)
    }
    await updateMessageStatus(row.id, { status: 'failed', error: result.error })
  },
})
