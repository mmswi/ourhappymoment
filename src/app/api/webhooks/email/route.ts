import { updateMessageStatusByProviderId } from '@/features/messaging/server/mutations'
import { logger } from '@/lib/observability/logger'

// Resend delivery webhook. TODO(review): verify the Svix signature against the webhook secret
// before trusting the payload (D-obs/secret). For now we map known event types idempotently.
export const POST = async (request: Request): Promise<Response> => {
  const payload = (await request.json().catch(() => null)) as {
    type?: string
    data?: { email_id?: string }
  } | null
  if (!payload?.type || !payload.data?.email_id) {
    return Response.json({ ok: false }, { status: 400 })
  }

  const providerMessageId = payload.data.email_id
  if (payload.type === 'email.delivered') {
    await updateMessageStatusByProviderId(providerMessageId, {
      status: 'delivered',
      deliveredAt: new Date(),
    })
  } else if (payload.type === 'email.bounced' || payload.type === 'email.complained') {
    await updateMessageStatusByProviderId(providerMessageId, { status: 'bounced' })
  } else {
    logger.info('webhook.email.ignored', { type: payload.type })
  }
  return Response.json({ ok: true })
}
