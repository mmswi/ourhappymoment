import { intlLocaleFor, type Locale, minorScaleFor } from '@/i18n/config'

// Locale-aware Intl wrappers (render-time only). Intl instances are cached (constructing per call
// is slow). Money from integer minor units (01 §6); dates from UTC + venue day.

const numberFormatters = new Map<string, Intl.NumberFormat>()
const currencyFormatters = new Map<string, Intl.NumberFormat>()
const dateFormatters = new Map<string, Intl.DateTimeFormat>()

type FormatMoneyInput = { amountMinor: number; currency: string; locale: Locale }
export const formatMoney = ({ amountMinor, currency, locale }: FormatMoneyInput): string => {
  const cacheKey = `${locale}:${currency}`
  let formatter = currencyFormatters.get(cacheKey)
  if (!formatter) {
    formatter = new Intl.NumberFormat(intlLocaleFor(locale), { style: 'currency', currency })
    currencyFormatters.set(cacheKey, formatter)
  }
  return formatter.format(amountMinor / minorScaleFor(currency))
}

type FormatDateInput = { utc: Date; locale: Locale; timeZone?: string }
export const formatDate = ({
  utc,
  locale,
  timeZone = 'Europe/Bucharest',
}: FormatDateInput): string => {
  const cacheKey = `${locale}:${timeZone}`
  let formatter = dateFormatters.get(cacheKey)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(intlLocaleFor(locale), { dateStyle: 'long', timeZone })
    dateFormatters.set(cacheKey, formatter)
  }
  return formatter.format(utc)
}

export const formatNumber = (value: number, locale: Locale): string => {
  let formatter = numberFormatters.get(locale)
  if (!formatter) {
    formatter = new Intl.NumberFormat(intlLocaleFor(locale))
    numberFormatters.set(locale, formatter)
  }
  return formatter.format(value)
}

// Relative time for the public countdown ("in 3 days").
export const formatRelativeDays = (days: number, locale: Locale): string =>
  new Intl.RelativeTimeFormat(intlLocaleFor(locale), { numeric: 'auto' }).format(days, 'day')
