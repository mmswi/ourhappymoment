import { redirect } from 'next/navigation'
import { AppLink } from '@/components/app-link'
import { Card, CardTitle } from '@/components/card'
import { LogoutButton } from '@/features/accounts/components/logout-button'
import {
  getCurrentUser,
  getUpcomingEvents,
  listMyWeddings,
} from '@/features/accounts/server/queries'
import { I18nProvider } from '@/i18n/client'
import { formatDate } from '@/i18n/format'
import { getMessagesSlice, getRequestLocale, getTranslations } from '@/i18n/server'
import { requireUser } from '@/lib/auth/require'

const DashboardPage = async () => {
  const userId = await requireUser()
  const user = await getCurrentUser(userId)
  const locale = await getRequestLocale({ userLocale: user?.locale })
  const t = await getTranslations(['accounts', 'common'], locale)

  // Parallel server fetches — no waterfall.
  const [weddings, upcoming] = await Promise.all([
    listMyWeddings(userId),
    getUpcomingEvents(userId),
  ])

  if (weddings.length === 0) redirect('/onboarding')

  const slice = getMessagesSlice(['accounts', 'common'], locale)

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-lg p-lg">
      <header className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-semibold">{t('accounts.dashboard.title')}</h1>
        <I18nProvider {...slice}>
          <LogoutButton />
        </I18nProvider>
      </header>

      {upcoming.length > 0 ? (
        <Card>
          <CardTitle>{t('accounts.dashboard.upcoming')}</CardTitle>
          <ul className="flex flex-col gap-sm">
            {upcoming.map((wedding) => (
              <li key={wedding.id} className="flex justify-between text-sm">
                <AppLink href={`/weddings/${wedding.id}`}>{wedding.coupleNames}</AppLink>
                {wedding.eventDate ? (
                  <span className="text-muted">
                    {formatDate({ utc: new Date(wedding.eventDate), locale })}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <section className="grid gap-md sm:grid-cols-2">
        {weddings.map((wedding) => (
          <AppLink key={wedding.id} href={`/weddings/${wedding.id}`} className="no-underline">
            <Card className="hover:shadow-overlay">
              <h2 className="font-display text-lg font-semibold text-foreground">
                {wedding.coupleNames}
              </h2>
              <p className="text-sm text-muted">/{wedding.slug}</p>
            </Card>
          </AppLink>
        ))}
        <AppLink href="/onboarding" className="no-underline">
          <Card className="flex items-center justify-center text-accent">
            + {t('accounts.dashboard.createWedding')}
          </Card>
        </AppLink>
      </section>
    </main>
  )
}

export default DashboardPage
