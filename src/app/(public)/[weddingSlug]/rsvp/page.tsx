import { notFound } from 'next/navigation'
import { Card, CardTitle } from '@/components/card'
import { listMenus } from '@/features/menu/server/queries'
import { RsvpForm } from '@/features/rsvp/components/rsvp-form'
import { getRsvpForGroup } from '@/features/rsvp/server/queries'
import { getWeddingBasicsById } from '@/features/weddings/server/queries'
import { I18nProvider } from '@/i18n/client'
import { getMessagesSlice, getRequestLocale, getTranslations } from '@/i18n/server'
import { getPrincipal } from '@/lib/auth/session'

type PageProps = { params: Promise<{ weddingSlug: string }> }

const PublicRsvpPage = async ({ params }: PageProps) => {
  const { weddingSlug } = await params
  const principal = await getPrincipal()

  // Guests reach this only via a magic link (which set their session). No session → prompt them.
  if (principal.type !== 'guest') {
    const t = await getTranslations(['rsvp', 'common'], await getRequestLocale())
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-lg">
        <Card>
          <CardTitle>{t('rsvp.guestTitle')}</CardTitle>
          <p className="text-sm text-muted">{t('common.state.error')}</p>
        </Card>
      </main>
    )
  }

  // The session's wedding is the hard scope — verify the URL slug matches it (01 §1).
  const basics = await getWeddingBasicsById(principal.weddingId)
  if (!basics || basics.slug !== weddingSlug) notFound()

  const locale = await getRequestLocale({ weddingLocale: basics.defaultLocale })
  const t = await getTranslations(['rsvp'], locale)
  const [initial, activeMenus] = await Promise.all([
    getRsvpForGroup(principal.weddingId, principal.guestGroupId),
    listMenus(principal.weddingId, true),
  ])
  const menuOptions = activeMenus.map((m) => ({ id: m.id, name: m.name }))
  const slice = getMessagesSlice(['rsvp', 'menu', 'common', 'errors'], locale)

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col gap-lg p-lg">
      <header>
        <p className="font-display text-2xl font-semibold">{basics.coupleNames}</p>
        <h1 className="text-lg text-muted">{t('rsvp.guestTitle')}</h1>
      </header>
      <I18nProvider {...slice}>
        <RsvpForm initial={initial} menus={menuOptions} />
      </I18nProvider>
    </main>
  )
}

export default PublicRsvpPage
