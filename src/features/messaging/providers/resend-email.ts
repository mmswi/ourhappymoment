import 'server-only'
import type { EmailMessage, EmailProvider, SendResult } from '@/features/messaging/providers/types'
import { serverEnv } from '@/lib/env'
import { logger } from '@/lib/observability/logger'

const TIMEOUT_MS = 10_000

// Resend adapter (D2). When RESEND_API_KEY is unset (dev), it logs and returns a synthetic id so
// flows are exercisable without a real account. TODO(review): harden retry classification by status.
export const resendEmailProvider: EmailProvider = {
  name: 'resend',
  send: async (message: EmailMessage): Promise<SendResult> => {
    const apiKey = serverEnv.RESEND_API_KEY
    const from = serverEnv.EMAIL_FROM ?? 'noreply@ourhappymoment.local'
    if (!apiKey) {
      logger.warn('email.dev_stub', { to: maskEmail(message.to), subject: message.subject })
      return { ok: true, providerMessageId: `dev-${Date.now()}` }
    }
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from,
          to: message.to,
          subject: message.subject,
          html: message.html,
          text: message.text,
          reply_to: message.replyTo,
        }),
        signal: controller.signal,
      })
      clearTimeout(timer)
      if (!response.ok) {
        const isRetryable = response.status >= 500 || response.status === 429
        return { ok: false, error: `resend ${response.status}`, isRetryable }
      }
      const data = (await response.json()) as { id?: string }
      return { ok: true, providerMessageId: data.id ?? `resend-${Date.now()}` }
    } catch (error) {
      // Network/timeout — retryable. Never leak the raw error to a caller-facing field.
      logger.error('email.send_failed', { provider: 'resend', error: String(error) })
      return { ok: false, error: 'email_send_failed', isRetryable: true }
    }
  },
}

const maskEmail = (email: string): string => {
  const [user, domain] = email.split('@')
  if (!domain || !user) return '***'
  return `${user.slice(0, 2)}***@${domain}`
}
