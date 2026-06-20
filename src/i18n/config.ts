import { z } from 'zod'

// Locale set is the 00 §7 enum. ACTIVE_LOCALES ship now; the rest are catalogued-but-hidden.
export const LOCALE_VALUES = ['ro', 'en', 'de', 'it', 'fr'] as const
export const ACTIVE_LOCALES = ['ro', 'en'] as const
export const DEFAULT_LOCALE = 'ro' as const

export const localeSchema = z.enum(LOCALE_VALUES)
export type Locale = z.infer<typeof localeSchema>

export const activeLocaleSchema = z.enum(['ro', 'en'])
export type ActiveLocale = z.infer<typeof activeLocaleSchema>

type LocaleMeta = {
  nativeName: string
  bcp47: string
  intlLocale: string
  currencyDefault: string
}

export const LOCALE_META: Record<Locale, LocaleMeta> = {
  ro: { nativeName: 'Română', bcp47: 'ro', intlLocale: 'ro-RO', currencyDefault: 'RON' },
  en: { nativeName: 'English', bcp47: 'en', intlLocale: 'en-GB', currencyDefault: 'RON' },
  de: { nativeName: 'Deutsch', bcp47: 'de', intlLocale: 'de-DE', currencyDefault: 'EUR' },
  it: { nativeName: 'Italiano', bcp47: 'it', intlLocale: 'it-IT', currencyDefault: 'EUR' },
  fr: { nativeName: 'Français', bcp47: 'fr', intlLocale: 'fr-FR', currencyDefault: 'EUR' },
}

export const intlLocaleFor = (locale: Locale): string => LOCALE_META[locale].intlLocale

// Minor-unit scale per currency (RON/EUR/USD = 100). Money is integer minor units (01 §6).
export const minorScaleFor = (_currency: string): number => 100

export const isActiveLocale = (value: string): value is ActiveLocale =>
  (ACTIVE_LOCALES as readonly string[]).includes(value)
