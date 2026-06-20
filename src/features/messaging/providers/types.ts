// Vendor-agnostic provider interfaces. Feature code depends on these, NEVER the SDK. Adapters live
// alongside and are imported only by the worker. Every send maps failures to isRetryable.

export type LocaleCode = 'ro' | 'en' | 'de' | 'it' | 'fr'

export type EmailMessage = {
  to: string
  subject: string
  html: string
  text: string
  replyTo?: string
}

export type SendResult =
  | { ok: true; providerMessageId: string }
  | { ok: false; error: string; isRetryable: boolean }

export type EmailProvider = {
  name: string
  send: (message: EmailMessage) => Promise<SendResult>
}

export type WhatsAppTemplateInput = {
  to: string
  templateName: string
  locale: LocaleCode
  variables: Record<string, string>
}

export type WhatsAppProvider = {
  name: string
  sendTemplate: (input: WhatsAppTemplateInput) => Promise<SendResult>
}
