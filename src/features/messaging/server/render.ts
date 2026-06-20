// Pure template rendering: interpolate {{token}} placeholders (couple names, event date, the magic
// link, etc.) into subject/body. No hard-coded strings — bodies come from message_templates.
type RenderInput = {
  subject?: string | null
  body: string
  variables: Record<string, string>
}

const interpolate = (template: string, variables: Record<string, string>): string =>
  template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_match, key: string) => variables[key] ?? '')

export const renderTemplate = ({
  subject,
  body,
  variables,
}: RenderInput): { subject?: string; body: string } => ({
  subject: subject ? interpolate(subject, variables) : undefined,
  body: interpolate(body, variables),
})

// Locale-aware event-date formatting for templates. TODO(review): route through 11-i18n's formatter
// once it lands; uses Intl directly for now.
export const formatEventDate = (date: Date, locale: string): string =>
  new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(date)
