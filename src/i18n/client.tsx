'use client'

import { createContext, useContext, useMemo } from 'react'
import { formatMessage } from '@/i18n/icu'

type I18nValue = { locale: string; messages: Record<string, string> }

const I18nContext = createContext<I18nValue | null>(null)

// Leaf-island provider. A Server Component renders this with ONLY the namespace×locale slice it
// needs (getMessagesSlice) — never the whole catalog (bundle discipline).
export const I18nProvider = ({
  locale,
  messages,
  children,
}: I18nValue & { children: React.ReactNode }) => {
  const value = useMemo(() => ({ locale, messages }), [locale, messages])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export const useTranslations = () => {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useTranslations must be used within <I18nProvider>')
  return (key: string, vars: Record<string, string | number | Date> = {}): string =>
    formatMessage(ctx.messages[key] ?? key, vars, ctx.locale)
}
