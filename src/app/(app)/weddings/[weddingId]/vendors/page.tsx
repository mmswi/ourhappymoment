import { notFound } from 'next/navigation'
import { AppLink } from '@/components/app-link'
import { getCurrentUser } from '@/features/accounts/server/queries'
import { VendorManager } from '@/features/vendors/components/vendor-manager'
import {
  getWeddingVendorSummary,
  listVendorsWithFinancials,
} from '@/features/vendors/server/queries'
import { getWeddingCurrency, getWeddingForPrincipal } from '@/features/weddings/server/queries'
import { I18nProvider } from '@/i18n/client'
import type { Locale } from '@/i18n/config'
import { getMessagesSlice, getRequestLocale, getTranslations } from '@/i18n/server'
import { authorizeMember } from '@/lib/auth/access'
import { requireUser } from '@/lib/auth/require'
import { getPrincipal } from '@/lib/auth/session'

type PageProps = { params: Promise<{ weddingId: string }> }

const VendorsPage = async ({ params }: PageProps) => {
  await requireUser()
  const { weddingId } = await params
  const access = await authorizeMember(weddingId, 'vendor.manage')
  if (!access.ok) notFound()

  const principal = await getPrincipal()
  const wedding = await getWeddingForPrincipal({ principal, weddingId })
  if (!wedding.ok) notFound()

  const user = principal.type === 'user' ? await getCurrentUser(principal.userId) : null
  const locale = (await getRequestLocale({ userLocale: user?.locale })) as Locale
  const t = await getTranslations(['vendors'], locale)
  const [vendors, summary, currency] = await Promise.all([
    listVendorsWithFinancials(weddingId),
    getWeddingVendorSummary(weddingId),
    getWeddingCurrency(weddingId),
  ])
  const slice = getMessagesSlice(['vendors', 'common', 'errors'], locale)

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-lg p-lg">
      <header>
        <AppLink href={`/weddings/${weddingId}`}>← {wedding.data.coupleNames}</AppLink>
        <h1 className="mt-sm font-display text-2xl font-semibold">{t('vendors.title')}</h1>
      </header>
      <I18nProvider {...slice}>
        <VendorManager
          weddingId={weddingId}
          vendors={vendors}
          summary={summary}
          currency={currency ?? 'RON'}
          locale={locale}
        />
      </I18nProvider>
    </main>
  )
}

export default VendorsPage
