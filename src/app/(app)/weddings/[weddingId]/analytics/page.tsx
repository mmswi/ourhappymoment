import { notFound } from 'next/navigation'
import { AppLink } from '@/components/app-link'
import { Card, CardTitle } from '@/components/card'
import { getCurrentUser } from '@/features/accounts/server/queries'
import { PredictionPanel } from '@/features/ai-prediction/components/prediction-panel'
import { getLatestPrediction } from '@/features/ai-prediction/server/queries'
import { getDashboard } from '@/features/analytics/server/queries'
import { getWeddingCurrency, getWeddingForPrincipal } from '@/features/weddings/server/queries'
import { I18nProvider } from '@/i18n/client'
import type { Locale } from '@/i18n/config'
import { formatMoney, formatNumber } from '@/i18n/format'
import { getMessagesSlice, getRequestLocale, getTranslations } from '@/i18n/server'
import { authorizeMember } from '@/lib/auth/access'
import { requireUser } from '@/lib/auth/require'
import { getPrincipal } from '@/lib/auth/session'

type PageProps = { params: Promise<{ weddingId: string }> }

const VendorsPage = async ({ params }: PageProps) => {
  await requireUser()
  const { weddingId } = await params
  const access = await authorizeMember(weddingId, 'analytics.view')
  if (!access.ok) notFound()

  const principal = await getPrincipal()
  const wedding = await getWeddingForPrincipal({ principal, weddingId })
  if (!wedding.ok) notFound()

  const user = principal.type === 'user' ? await getCurrentUser(principal.userId) : null
  const locale = (await getRequestLocale({ userLocale: user?.locale })) as Locale
  const t = await getTranslations(['analytics'], locale)
  const currency = (await getWeddingCurrency(weddingId)) ?? 'RON'
  const [kpis, prediction] = await Promise.all([
    getDashboard(weddingId, currency),
    getLatestPrediction(weddingId),
  ])
  const predictionSlice = getMessagesSlice(['prediction', 'common', 'errors'], locale)

  const pct = (n: number) => `${formatNumber(Math.round(n * 100), locale)}%`
  const money = (m: number) => formatMoney({ amountMinor: m, currency, locale })

  const cards: { label: string; value: string }[] = [
    { label: t('analytics.invited'), value: formatNumber(kpis.invitedGuests, locale) },
    { label: t('analytics.confirmed'), value: formatNumber(kpis.confirmedGroups, locale) },
    { label: t('analytics.pending'), value: formatNumber(kpis.pendingGroups, locale) },
    { label: t('analytics.attendanceRate'), value: pct(kpis.attendanceRate) },
    { label: t('analytics.responseRate'), value: pct(kpis.responseRate) },
    { label: t('analytics.invitationsSent'), value: formatNumber(kpis.invitationsSent, locale) },
    { label: t('analytics.vendorRemaining'), value: money(kpis.vendorRemainingMinor) },
    { label: t('analytics.budgetRemaining'), value: money(kpis.budgetRemainingMinor) },
    { label: t('analytics.occupancy'), value: formatNumber(kpis.accommodationOccupancy, locale) },
  ]

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-lg p-lg">
      <header>
        <AppLink href={`/weddings/${weddingId}`}>← {wedding.data.coupleNames}</AppLink>
        <h1 className="mt-sm font-display text-2xl font-semibold">{t('analytics.title')}</h1>
      </header>

      <section className="grid grid-cols-2 gap-md sm:grid-cols-3">
        {cards.map((card) => (
          <Card key={card.label} className="text-center">
            <p className="text-2xl font-semibold text-foreground">{card.value}</p>
            <p className="text-xs text-muted">{card.label}</p>
          </Card>
        ))}
      </section>

      <I18nProvider {...predictionSlice}>
        <PredictionPanel weddingId={weddingId} prediction={prediction} locale={locale} />
      </I18nProvider>

      {kpis.mealCounts.length > 0 ? (
        <Card>
          <CardTitle>{t('analytics.menuBreakdown')}</CardTitle>
          <table className="w-full text-sm">
            <caption className="sr-only">{t('analytics.menuBreakdown')}</caption>
            <tbody>
              {kpis.mealCounts.map((m) => (
                <tr key={m.menuId} className="border-border border-b">
                  <th scope="row" className="py-xs text-left font-normal">
                    {m.name}
                  </th>
                  <td className="py-xs text-right">{formatNumber(m.count, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}
    </main>
  )
}

export default VendorsPage
