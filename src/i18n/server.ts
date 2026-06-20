import 'server-only'
import { cookies, headers } from 'next/headers'
import { buildMessages, type Namespace } from '@/i18n/catalogs'
import { DEFAULT_LOCALE, type Locale } from '@/i18n/config'
import { formatMessage } from '@/i18n/icu'
import { resolveLocale } from '@/i18n/resolve-locale'

export type TranslateFn = (key: string, vars?: Record<string, string | number | Date>) => string

const LOCALE_COOKIE = 'ourhappymoment:locale'

// Resolve the request locale from cookie + Accept-Language. Callers with a user/wedding in scope
// pass those for higher-precedence resolution (see resolveLocale).
type RequestLocaleInput = { userLocale?: string | null; weddingLocale?: string | null }
export const getRequestLocale = async (input: RequestLocaleInput = {}): Promise<Locale> => {
  const cookieStore = await cookies()
  const headerStore = await headers()
  const { locale } = resolveLocale({
    explicit: cookieStore.get(LOCALE_COOKIE)?.value,
    userLocale: input.userLocale,
    weddingLocale: input.weddingLocale,
    acceptLanguage: headerStore.get('accept-language'),
  })
  return locale
}

// Server Component translator. Loads only the requested namespaces for the locale; HTML carries
// text, not catalogs. Pass a resolved locale, or omit to default (callers usually resolve first).
export const getTranslations = async (
  namespaces: Namespace[],
  locale: Locale = DEFAULT_LOCALE,
): Promise<TranslateFn> => {
  const messages = buildMessages(namespaces, locale)
  return (key, vars = {}) => formatMessage(messages[key] ?? key, vars, locale)
}

// Slice for a client island: { locale, messages } a Server Component serializes into <I18nProvider>.
export const getMessagesSlice = (
  namespaces: Namespace[],
  locale: Locale,
): { locale: Locale; messages: Record<string, string> } => ({
  locale,
  messages: buildMessages(namespaces, locale),
})
