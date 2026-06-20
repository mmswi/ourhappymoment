import { notFound } from 'next/navigation'
import { AppLink } from '@/components/app-link'
import { Card, CardTitle } from '@/components/card'
import { getCurrentUser } from '@/features/accounts/server/queries'
import { getWeddingForPrincipal } from '@/features/weddings/server/queries'
import { getRequestLocale, getTranslations } from '@/i18n/server'
import { requireUser } from '@/lib/auth/require'
import { getPrincipal } from '@/lib/auth/session'

type PageProps = { params: Promise<{ weddingId: string }> }

const WeddingOverviewPage = async ({ params }: PageProps) => {
  await requireUser()
  const { weddingId } = await params
  const principal = await getPrincipal()
  const result = await getWeddingForPrincipal({ principal, weddingId })
  // "not found" and "unauthorized" look identical to avoid leaking another tenant's existence.
  if (!result.ok) notFound()

  const wedding = result.data
  const user = principal.type === 'user' ? await getCurrentUser(principal.userId) : null
  const locale = await getRequestLocale({ userLocale: user?.locale })
  const t = await getTranslations(['common'], locale)

  const sections = [
    'guests',
    'rsvp',
    'menu',
    'tables',
    'vendors',
    'website',
    'invitations',
  ] as const

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-lg p-lg">
      <header>
        <AppLink href="/dashboard">← {t('common.nav.dashboard')}</AppLink>
        <h1 className="mt-sm font-display text-2xl font-semibold">{wedding.coupleNames}</h1>
        <p className="text-sm text-muted">/{wedding.slug}</p>
      </header>
      <section className="grid gap-md sm:grid-cols-2">
        {sections.map((section) => (
          <AppLink
            key={section}
            href={`/weddings/${weddingId}/${section}`}
            className="no-underline"
          >
            <Card className="hover:shadow-overlay">
              <CardTitle>{t(`common.nav.${section}`)}</CardTitle>
            </Card>
          </AppLink>
        ))}
      </section>
    </main>
  )
}

export default WeddingOverviewPage
