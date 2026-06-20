import { notFound } from 'next/navigation'
import { AppLink } from '@/components/app-link'
import { Card, CardTitle } from '@/components/card'
import { EmptyState } from '@/components/empty-state'
import { getCurrentUser } from '@/features/accounts/server/queries'
import {
  RemoveSavedVenueButton,
  SaveVenueButton,
} from '@/features/venue-discovery/components/venue-actions'
import { formatRating } from '@/features/venue-discovery/domain/filters'
import { listSavedVenues, searchVenues } from '@/features/venue-discovery/server/queries'
import { venueFiltersSchema } from '@/features/venue-discovery/validation'
import { getWeddingForPrincipal } from '@/features/weddings/server/queries'
import { I18nProvider } from '@/i18n/client'
import { getMessagesSlice, getRequestLocale, getTranslations } from '@/i18n/server'
import { authorizeMember } from '@/lib/auth/access'
import { requireUser } from '@/lib/auth/require'
import { getPrincipal } from '@/lib/auth/session'

type PageProps = {
  params: Promise<{ weddingId: string }>
  searchParams: Promise<Record<string, string>>
}

const VenuesPage = async ({ params, searchParams }: PageProps) => {
  await requireUser()
  const { weddingId } = await params
  const access = await authorizeMember(weddingId, 'venue.save')
  if (!access.ok) notFound()

  const principal = await getPrincipal()
  const wedding = await getWeddingForPrincipal({ principal, weddingId })
  if (!wedding.ok) notFound()

  const user = principal.type === 'user' ? await getCurrentUser(principal.userId) : null
  const locale = await getRequestLocale({ userLocale: user?.locale })
  const t = await getTranslations(['venues'], locale)

  const filters = venueFiltersSchema.parse(await searchParams)
  const [results, saved] = await Promise.all([searchVenues(filters), listSavedVenues(weddingId)])
  const slice = getMessagesSlice(['venues', 'common', 'errors'], locale)

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-lg p-lg">
      <header>
        <AppLink href={`/weddings/${weddingId}`}>← {wedding.data.coupleNames}</AppLink>
        <h1 className="mt-sm font-display text-2xl font-semibold">{t('venues.title')}</h1>
      </header>

      <form className="flex flex-wrap items-end gap-sm">
        <label className="flex flex-col gap-xs text-sm">
          {t('venues.city')}
          <input name="city" className="rounded-md border border-border px-md py-sm" />
        </label>
        <label className="flex flex-col gap-xs text-sm">
          {t('venues.capacity')}
          <input
            type="number"
            name="capacityFor"
            min="1"
            className="rounded-md border border-border px-md py-sm"
          />
        </label>
        <button
          type="submit"
          className="rounded-md bg-accent px-md py-sm text-sm text-accent-foreground"
        >
          {t('venues.search')}
        </button>
      </form>

      <I18nProvider {...slice}>
        <section className="flex flex-col gap-md">
          {results.length === 0 ? <EmptyState title={t('venues.empty')} /> : null}
          {results.map((venue) => (
            <Card key={venue.id} className="flex items-center justify-between">
              <span>
                <span className="font-medium">{venue.name}</span>{' '}
                <span className="text-sm text-muted">
                  · {t(`venues.type.${venue.type}`)} · {venue.city} ·{' '}
                  {formatRating(venue.rating, locale)}
                </span>
              </span>
              <SaveVenueButton weddingId={weddingId} venueId={venue.id} />
            </Card>
          ))}
        </section>

        <section>
          <CardTitle>
            {t('venues.saved')} ({saved.length})
          </CardTitle>
          <ul className="flex flex-col gap-sm">
            {saved.map((s) => (
              <li key={s.savedVenueId}>
                <Card className="flex items-center justify-between">
                  <span>
                    {s.venue.name} <span className="text-sm text-muted">· {s.venue.city}</span>
                  </span>
                  <RemoveSavedVenueButton weddingId={weddingId} savedVenueId={s.savedVenueId} />
                </Card>
              </li>
            ))}
          </ul>
        </section>
      </I18nProvider>
    </main>
  )
}

export default VenuesPage
