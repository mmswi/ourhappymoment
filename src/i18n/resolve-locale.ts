import { ACTIVE_LOCALES, DEFAULT_LOCALE, type Locale, localeSchema } from '@/i18n/config'

// Pure precedence resolver (11 §4): explicit → user → wedding → Accept-Language → default.
// A guest never escapes their wedding scope — the caller only ever passes that wedding's locale.
export type LocaleSource = 'explicit' | 'user' | 'wedding' | 'accept-language' | 'default'

type ResolveInput = {
  explicit?: string | null // url segment or language-switcher cookie
  userLocale?: string | null // users.locale
  weddingLocale?: string | null // weddings.default_locale
  acceptLanguage?: string | null
}

const toActive = (value?: string | null): Locale | null => {
  if (!value) return null
  const parsed = localeSchema.safeParse(value)
  if (!parsed.success) return null
  return (ACTIVE_LOCALES as readonly string[]).includes(parsed.data) ? parsed.data : null
}

const fromAcceptLanguage = (header?: string | null): Locale | null => {
  if (!header) return null
  for (const part of header.split(',')) {
    const tag = part.split(';')[0]?.trim().slice(0, 2).toLowerCase()
    const active = toActive(tag)
    if (active) return active
  }
  return null
}

export const resolveLocale = ({
  explicit,
  userLocale,
  weddingLocale,
  acceptLanguage,
}: ResolveInput): { locale: Locale; source: LocaleSource } => {
  const explicitHit = toActive(explicit)
  if (explicitHit) return { locale: explicitHit, source: 'explicit' }
  const userHit = toActive(userLocale)
  if (userHit) return { locale: userHit, source: 'user' }
  const weddingHit = toActive(weddingLocale)
  if (weddingHit) return { locale: weddingHit, source: 'wedding' }
  const acceptHit = fromAcceptLanguage(acceptLanguage)
  if (acceptHit) return { locale: acceptHit, source: 'accept-language' }
  return { locale: DEFAULT_LOCALE, source: 'default' }
}
