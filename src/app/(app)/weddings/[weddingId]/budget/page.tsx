import { notFound } from 'next/navigation'
import { AppLink } from '@/components/app-link'
import { getCurrentUser } from '@/features/accounts/server/queries'
import { BudgetManager } from '@/features/budget/components/budget-manager'
import { getBudgetOverview } from '@/features/budget/server/queries'
import { getWeddingCurrency, getWeddingForPrincipal } from '@/features/weddings/server/queries'
import { I18nProvider } from '@/i18n/client'
import type { Locale } from '@/i18n/config'
import { getMessagesSlice, getRequestLocale, getTranslations } from '@/i18n/server'
import { authorizeMember } from '@/lib/auth/access'
import { requireUser } from '@/lib/auth/require'
import { getPrincipal } from '@/lib/auth/session'

type PageProps = { params: Promise<{ weddingId: string }> }

const BudgetPage = async ({ params }: PageProps) => {
  await requireUser()
  const { weddingId } = await params
  const access = await authorizeMember(weddingId, 'budget.manage')
  if (!access.ok) notFound()

  const principal = await getPrincipal()
  const wedding = await getWeddingForPrincipal({ principal, weddingId })
  if (!wedding.ok) notFound()

  const user = principal.type === 'user' ? await getCurrentUser(principal.userId) : null
  const locale = (await getRequestLocale({ userLocale: user?.locale })) as Locale
  const t = await getTranslations(['budget'], locale)
  const [view, currency] = await Promise.all([
    getBudgetOverview(weddingId),
    getWeddingCurrency(weddingId),
  ])
  const slice = getMessagesSlice(['budget', 'common', 'errors'], locale)

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-lg p-lg">
      <header>
        <AppLink href={`/weddings/${weddingId}`}>← {wedding.data.coupleNames}</AppLink>
        <h1 className="mt-sm font-display text-2xl font-semibold">{t('budget.title')}</h1>
      </header>
      <I18nProvider {...slice}>
        <BudgetManager
          weddingId={weddingId}
          view={view}
          currency={currency ?? 'RON'}
          locale={locale}
        />
      </I18nProvider>
    </main>
  )
}

export default BudgetPage
