import { updateMessageStatusByProviderId } from '@/features/messaging/server/mutations'
import { serverEnv } from '@/lib/env'
import { logger } from '@/lib/observability/logger'

const STATUS_MAP: Record<string, 'sent' | 'delivered' | 'failed'> = {
  sent: 'sent',
  delivered: 'delivered',
  read: 'delivered',
  failed: 'failed',
}

// Meta webhook verification handshake (GET) — echoes hub.challenge if the verify token matches.
export const GET = async (request: Request): Promise<Response> => {
  const url = new URL(request.url)
  const mode = url.searchParams.get('hub.mode')
  const token = url.searchParams.get('hub.verify_token')
  const challenge = url.searchParams.get('hub.challenge')
  const verifyToken = serverEnv.WHATSAPP_ACCESS_TOKEN
  const verified = mode === 'subscribe' && Boolean(verifyToken) && token === verifyToken
  if (verified && challenge) return new Response(challenge, { status: 200 })
  return new Response('forbidden', { status: 403 })
}

// Delivery-status callbacks. TODO(review): verify the X-Hub-Signature-256 HMAC before trusting.
export const POST = async (request: Request): Promise<Response> => {
  const payload = (await request.json().catch(() => null)) as {
    entry?: {
      changes?: { value?: { statuses?: { id: string; status: string }[] } }[]
    }[]
  } | null

  const statuses =
    payload?.entry?.flatMap(
      (entry) => entry.changes?.flatMap((change) => change.value?.statuses ?? []) ?? [],
    ) ?? []

  for (const status of statuses) {
    const mapped = STATUS_MAP[status.status]
    if (!mapped) {
      logger.info('webhook.whatsapp.ignored', { status: status.status })
      continue
    }
    await updateMessageStatusByProviderId(status.id, {
      status: mapped,
      ...(mapped === 'delivered' ? { deliveredAt: new Date() } : {}),
    })
  }
  return Response.json({ ok: true })
}
