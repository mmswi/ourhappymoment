import 'server-only'
import type {
  SendResult,
  WhatsAppProvider,
  WhatsAppTemplateInput,
} from '@/features/messaging/providers/types'
import { serverEnv } from '@/lib/env'
import { logger } from '@/lib/observability/logger'

const TIMEOUT_MS = 10_000

// Meta WhatsApp Cloud API adapter (D3). D10: go-live needs Meta business verification + approved
// templates — outside the 24h session window only templates send (we model template + variables).
// When creds are unset (dev), logs + returns a synthetic id. TODO(review): wire signature + status.
export const metaWhatsAppProvider: WhatsAppProvider = {
  name: 'meta',
  sendTemplate: async (input: WhatsAppTemplateInput): Promise<SendResult> => {
    const token = serverEnv.WHATSAPP_ACCESS_TOKEN
    const phoneNumberId = serverEnv.WHATSAPP_PHONE_NUMBER_ID
    if (!token || !phoneNumberId) {
      logger.warn('whatsapp.dev_stub', { to: maskPhone(input.to), template: input.templateName })
      return { ok: true, providerMessageId: `dev-${Date.now()}` }
    }
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
      const response = await fetch(`https://graph.facebook.com/v20.0/${phoneNumberId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: input.to,
          type: 'template',
          template: {
            name: input.templateName,
            language: { code: input.locale },
            components: buildComponents(input.variables),
          },
        }),
        signal: controller.signal,
      })
      clearTimeout(timer)
      if (!response.ok) {
        const isRetryable = response.status >= 500 || response.status === 429
        return { ok: false, error: `whatsapp ${response.status}`, isRetryable }
      }
      const data = (await response.json()) as { messages?: { id: string }[] }
      const id = data.messages?.[0]?.id
      return { ok: true, providerMessageId: id ?? `meta-${Date.now()}` }
    } catch (error) {
      logger.error('whatsapp.send_failed', { provider: 'meta', error: String(error) })
      return { ok: false, error: 'whatsapp_send_failed', isRetryable: true }
    }
  },
}

// Positional body params in declared order (Meta template body component).
const buildComponents = (variables: Record<string, string>) => {
  const parameters = Object.values(variables).map((text) => ({ type: 'text', text }))
  return parameters.length > 0 ? [{ type: 'body', parameters }] : []
}

const maskPhone = (phone: string): string => (phone.length <= 4 ? '***' : `***${phone.slice(-4)}`)
