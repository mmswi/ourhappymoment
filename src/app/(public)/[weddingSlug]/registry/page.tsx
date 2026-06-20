import { notFound } from 'next/navigation'
import { Card, CardTitle } from '@/components/card'
import { EmptyState } from '@/components/empty-state'
import { ContributeForm } from '@/features/registry/components/contribute-form'
import { getRegistryForSite } from '@/features/registry/server/queries'
import { getWeddingBasicsById, resolveWeddingBySlug } from '@/features/weddings/server/queries'
import { I18nProvider } from '@/i18n/client'
import type { Locale } from '@/i18n/config'
import { formatMoney } from '@/i18n/format'
import { getMessagesSlice, getRequestLocale, getTranslations } from '@/i18n/server'
import { getPrincipal } from '@/lib/auth/session'

type PageProps = { params: Promise<{ weddingSlug: string }> }

// Public registry: a guest sees their own wedding's registry; otherwise a published wedding's.
const PublicRegistryPage = async ({ params }: PageProps) => {
  const { weddingSlug } = await params
  const principal = await getPrincipal()

  let weddingId: string | null = null
  let currency = 'RON'
  if (principal.type === 'guest') {
    const basics = await getWeddingBasicsById(principal.weddingId)
    if (basics && basics.slug === weddingSlug) weddingId = principal.weddingId
  }
  if (!weddingId) {
    const published = await resolveWeddingBySlug(weddingSlug)
    if (published) {
      weddingId = published.id
      currency = published.currency
    }
  }
  if (!weddingId) notFound()

  const locale = (await getRequestLocale()) as Locale
  const t = await getTranslations(['registry'], locale)
  const items = await getRegistryForSite(weddingId)
  const slice = getMessagesSlice(['registry', 'common', 'errors'], locale)
  const isGuest = principal.type === 'guest'

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col gap-lg p-lg">
      <CardTitle>{t('registry.title')}</CardTitle>
      {items.length === 0 ? <EmptyState title={t('registry.empty')} /> : null}
      <I18nProvider {...slice}>
        {items.map((item) => (
          <Card key={item.id}>
            <h2 className="font-display text-lg">{item.title}</h2>
            {item.description ? <p className="text-sm text-muted">{item.description}</p> : null}
            {item.targetMinor ? (
              <div className="my-sm">
                <div
                  role="progressbar"
                  aria-valuenow={item.progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2 w-full rounded-pill bg-surface-muted"
                >
                  <div
                    className="h-2 rounded-pill bg-accent"
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
                <p className="mt-xs text-xs text-muted">
                  {formatMoney({ amountMinor: item.receivedMinor, currency, locale })}{' '}
                  {t('registry.of')}{' '}
                  {formatMoney({ amountMinor: item.targetMinor, currency, locale })} (
                  {item.progress}%)
                </p>
              </div>
            ) : null}
            {isGuest ? <ContributeForm registryItemId={item.id} /> : null}
          </Card>
        ))}
      </I18nProvider>
    </main>
  )
}

export default PublicRegistryPage
