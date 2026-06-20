import { describe, expect, it } from 'bun:test'
import { CATALOGS } from '@/i18n/catalogs'
import { formatMoney, formatNumber } from '@/i18n/format'
import { formatMessage } from '@/i18n/icu'
import { resolveLocale } from '@/i18n/resolve-locale'

describe('formatMoney / formatNumber', () => {
  it('formats RON minor units in ro without float drift', () => {
    const formatted = formatMoney({ amountMinor: 123450, currency: 'RON', locale: 'ro' })
    expect(formatted).toContain('1.234,50')
  })

  it('formats numbers per locale', () => {
    expect(formatNumber(1234.5, 'ro')).toBe('1.234,5')
    expect(formatNumber(1234.5, 'en')).toBe('1,234.5')
  })
})

describe('ICU formatMessage', () => {
  it('interpolates a variable', () => {
    expect(formatMessage('Bună, {name}!', { name: 'Ana' }, 'ro')).toBe('Bună, Ana!')
  })

  it('picks Romanian plural categories one/few/other and the exact =0', () => {
    const msg =
      '{count, plural, =0 {Niciun invitat} one {# invitat} few {# invitați} other {# de invitați}}'
    expect(formatMessage(msg, { count: 0 }, 'ro')).toBe('Niciun invitat')
    expect(formatMessage(msg, { count: 1 }, 'ro')).toBe('1 invitat')
    expect(formatMessage(msg, { count: 3 }, 'ro')).toBe('3 invitați')
    expect(formatMessage(msg, { count: 25 }, 'ro')).toBe('25 de invitați')
  })

  it('handles select', () => {
    const msg = '{g, select, female {Ea} male {El} other {Cineva}}'
    expect(formatMessage(msg, { g: 'female' }, 'ro')).toBe('Ea')
    expect(formatMessage(msg, { g: 'x' }, 'ro')).toBe('Cineva')
  })
})

describe('resolveLocale precedence', () => {
  // Romanian-only product: `ro` is the single active locale, so every resolution lands on `ro`.
  // The precedence *order* is still observable via the reported source.
  it('reports the highest-precedence source that supplied the active locale', () => {
    expect(resolveLocale({ explicit: 'ro', userLocale: 'ro' })).toEqual({
      locale: 'ro',
      source: 'explicit',
    })
    expect(resolveLocale({ userLocale: 'ro', weddingLocale: 'ro' })).toEqual({
      locale: 'ro',
      source: 'user',
    })
    expect(resolveLocale({ weddingLocale: 'ro' })).toEqual({
      locale: 'ro',
      source: 'wedding',
    })
    expect(resolveLocale({ acceptLanguage: 'ro-RO,ro;q=0.9' })).toEqual({
      locale: 'ro',
      source: 'accept-language',
    })
    expect(resolveLocale({})).toEqual({ locale: 'ro', source: 'default' })
  })

  it('falls through inactive/invalid locales to the next active hit (or default)', () => {
    // `en` is catalogued but inactive: an explicit `en` is skipped, the active `ro` user wins.
    expect(resolveLocale({ explicit: 'en', userLocale: 'ro' })).toEqual({
      locale: 'ro',
      source: 'user',
    })
    expect(resolveLocale({ acceptLanguage: 'en-US,en;q=0.9' })).toEqual({
      locale: 'ro',
      source: 'default',
    })
    expect(resolveLocale({ explicit: 'de', userLocale: 'en' })).toEqual({
      locale: 'ro',
      source: 'default',
    }) // neither de nor en active
    expect(resolveLocale({ explicit: 'zzz' }).locale).toBe('ro')
  })
})

describe('catalog completeness', () => {
  it('en has every key present in ro (no gaps), per namespace', () => {
    for (const ns of Object.keys(CATALOGS.ro) as (keyof typeof CATALOGS.ro)[]) {
      const roKeys = Object.keys(CATALOGS.ro[ns]).sort()
      const enKeys = Object.keys(CATALOGS.en[ns]).sort()
      expect(enKeys).toEqual(roKeys)
    }
  })
})
