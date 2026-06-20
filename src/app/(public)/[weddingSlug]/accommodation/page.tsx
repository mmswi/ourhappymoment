import { notFound } from 'next/navigation'
import { AppLink } from '@/components/app-link'
import { Card, CardTitle } from '@/components/card'
import { getGuestAccommodation, guestGroupIdOf } from '@/features/accommodation/server/queries'
import { getWeddingBasicsById } from '@/features/weddings/server/queries'
import { getRequestLocale, getTranslations } from '@/i18n/server'
import { getPrincipal } from '@/lib/auth/session'

type PageProps = { params: Promise<{ weddingSlug: string }> }

// Guest sees ONLY their own accommodation, resolved from the session — never the URL (01 §1).
const GuestAccommodationPage = async ({ params }: PageProps) => {
  const { weddingSlug } = await params
  const principal = await getPrincipal()
  if (principal.type !== 'guest') notFound()

  const basics = await getWeddingBasicsById(principal.weddingId)
  if (!basics || basics.slug !== weddingSlug) notFound()

  const locale = await getRequestLocale({ weddingLocale: basics.defaultLocale })
  const t = await getTranslations(['accommodation'], locale)

  const groupId =
    principal.guestGroupId ?? (await guestGroupIdOf(principal.weddingId, principal.guestId)) ?? ''
  const result = await getGuestAccommodation(principal.weddingId, principal.guestId, groupId)

  const mapsLink =
    result?.accommodation.lat != null && result.accommodation.lng != null
      ? `https://www.google.com/maps?q=${result.accommodation.lat},${result.accommodation.lng}`
      : null

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-lg p-lg">
      <Card>
        <CardTitle>{t('accommodation.myAccommodation')}</CardTitle>
        {result ? (
          <div className="flex flex-col gap-sm text-sm">
            <p className="font-display text-lg">{result.accommodation.name}</p>
            {result.accommodation.address ? <p>{result.accommodation.address}</p> : null}
            {result.accommodation.checkInInstructions ? (
              <p className="text-muted">{result.accommodation.checkInInstructions}</p>
            ) : null}
            {mapsLink ? (
              <AppLink href={mapsLink} isExternal>
                {t('accommodation.map')}: {result.accommodation.name}
              </AppLink>
            ) : null}
          </div>
        ) : (
          <p className="text-muted">{t('accommodation.none')}</p>
        )}
      </Card>
    </main>
  )
}

export default GuestAccommodationPage
