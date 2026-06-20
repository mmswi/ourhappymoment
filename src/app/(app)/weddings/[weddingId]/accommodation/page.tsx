import { notFound } from 'next/navigation'
import { AppLink } from '@/components/app-link'
import { AccommodationManager } from '@/features/accommodation/components/accommodation-manager'
import { listAccommodations } from '@/features/accommodation/server/queries'
import { getCurrentUser } from '@/features/accounts/server/queries'
import { listGroupsWithGuests } from '@/features/guests/server/queries'
import { getWeddingForPrincipal } from '@/features/weddings/server/queries'
import { I18nProvider } from '@/i18n/client'
import { getMessagesSlice, getRequestLocale, getTranslations } from '@/i18n/server'
import { authorizeMember } from '@/lib/auth/access'
import { requireUser } from '@/lib/auth/require'
import { getPrincipal } from '@/lib/auth/session'

type PageProps = { params: Promise<{ weddingId: string }> }

const AccommodationPage = async ({ params }: PageProps) => {
  await requireUser()
  const { weddingId } = await params
  const access = await authorizeMember(weddingId, 'accommodation.manage')
  if (!access.ok) notFound()

  const principal = await getPrincipal()
  const wedding = await getWeddingForPrincipal({ principal, weddingId })
  if (!wedding.ok) notFound()

  const user = principal.type === 'user' ? await getCurrentUser(principal.userId) : null
  const locale = await getRequestLocale({ userLocale: user?.locale })
  const t = await getTranslations(['accommodation'], locale)
  const [accommodations, groups] = await Promise.all([
    listAccommodations(weddingId),
    listGroupsWithGuests(weddingId),
  ])
  const slice = getMessagesSlice(['accommodation', 'common', 'errors'], locale)

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-lg p-lg">
      <header>
        <AppLink href={`/weddings/${weddingId}`}>← {wedding.data.coupleNames}</AppLink>
        <h1 className="mt-sm font-display text-2xl font-semibold">{t('accommodation.title')}</h1>
      </header>
      <I18nProvider {...slice}>
        <AccommodationManager
          weddingId={weddingId}
          accommodations={accommodations}
          groups={groups.map((g) => ({ id: g.id, label: g.label }))}
        />
      </I18nProvider>
    </main>
  )
}

export default AccommodationPage
