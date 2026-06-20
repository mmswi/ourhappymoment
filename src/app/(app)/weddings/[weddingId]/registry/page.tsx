import { notFound } from 'next/navigation'
import { AppLink } from '@/components/app-link'
import { getCurrentUser } from '@/features/accounts/server/queries'
import { RegistryManager } from '@/features/registry/components/registry-manager'
import { listRegistryItems } from '@/features/registry/server/queries'
import { getWeddingCurrency, getWeddingForPrincipal } from '@/features/weddings/server/queries'
import { I18nProvider } from '@/i18n/client'
import type { Locale } from '@/i18n/config'
import { getMessagesSlice, getRequestLocale, getTranslations } from '@/i18n/server'
import { authorizeMember } from '@/lib/auth/access'
import { requireUser } from '@/lib/auth/require'
import { getPrincipal } from '@/lib/auth/session'

type PageProps = { params: Promise<{ weddingId: string }> }

const RegistryPage = async ({ params }: PageProps) => {
  await requireUser()
  const { weddingId } = await params
  const access = await authorizeMember(weddingId, 'registry.manage')
  if (!access.ok) notFound()

  const principal = await getPrincipal()
  const wedding = await getWeddingForPrincipal({ principal, weddingId })
  if (!wedding.ok) notFound()

  const user = principal.type === 'user' ? await getCurrentUser(principal.userId) : null
  const locale = (await getRequestLocale({ userLocale: user?.locale })) as Locale
  const t = await getTranslations(['registry'], locale)
  const [items, currency] = await Promise.all([
    listRegistryItems(weddingId, true),
    getWeddingCurrency(weddingId),
  ])
  const slice = getMessagesSlice(['registry', 'common', 'errors'], locale)

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-lg p-lg">
      <header>
        <AppLink href={`/weddings/${weddingId}`}>← {wedding.data.coupleNames}</AppLink>
        <h1 className="mt-sm font-display text-2xl font-semibold">{t('registry.title')}</h1>
      </header>
      <I18nProvider {...slice}>
        <RegistryManager
          weddingId={weddingId}
          items={items}
          currency={currency ?? 'RON'}
          locale={locale}
        />
      </I18nProvider>
    </main>
  )
}

export default RegistryPage
