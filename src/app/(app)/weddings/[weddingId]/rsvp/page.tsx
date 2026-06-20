import { notFound } from 'next/navigation'
import { AppLink } from '@/components/app-link'
import { Card } from '@/components/card'
import { StatusPill } from '@/components/status-pill'
import { getCurrentUser } from '@/features/accounts/server/queries'
import { getRsvpStats, listRsvps } from '@/features/rsvp/server/queries'
import { getWeddingForPrincipal } from '@/features/weddings/server/queries'
import { formatNumber } from '@/i18n/format'
import { getRequestLocale, getTranslations } from '@/i18n/server'
import { authorizeMember } from '@/lib/auth/access'
import { requireUser } from '@/lib/auth/require'
import { getPrincipal } from '@/lib/auth/session'

type PageProps = { params: Promise<{ weddingId: string }> }

const toneFor = (status: string): 'success' | 'danger' | 'neutral' =>
  status === 'confirmed' ? 'success' : status === 'declined' ? 'danger' : 'neutral'

const RsvpDashboardPage = async ({ params }: PageProps) => {
  await requireUser()
  const { weddingId } = await params
  const access = await authorizeMember(weddingId, 'rsvp.viewAll')
  if (!access.ok) notFound()

  const principal = await getPrincipal()
  const wedding = await getWeddingForPrincipal({ principal, weddingId })
  if (!wedding.ok) notFound()

  const user = principal.type === 'user' ? await getCurrentUser(principal.userId) : null
  const locale = await getRequestLocale({ userLocale: user?.locale })
  const t = await getTranslations(['rsvp', 'common'], locale)

  const [stats, rows] = await Promise.all([getRsvpStats(weddingId), listRsvps(weddingId)])

  const kpis: { label: string; value: string }[] = [
    { label: t('rsvp.invited'), value: formatNumber(stats.invitedGuests, locale) },
    { label: t('rsvp.confirmed'), value: formatNumber(stats.confirmedGroups, locale) },
    { label: t('rsvp.declined'), value: formatNumber(stats.declinedGroups, locale) },
    { label: t('rsvp.pending'), value: formatNumber(stats.pendingGroups, locale) },
    {
      label: t('rsvp.attendanceRate'),
      value: `${formatNumber(Math.round(stats.attendanceRate * 100), locale)}%`,
    },
  ]

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-lg p-lg">
      <header>
        <AppLink href={`/weddings/${weddingId}`}>← {wedding.data.coupleNames}</AppLink>
        <h1 className="mt-sm font-display text-2xl font-semibold">{t('rsvp.title')}</h1>
      </header>

      <section className="grid grid-cols-2 gap-md sm:grid-cols-5">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="text-center">
            <p className="text-2xl font-semibold text-foreground">{kpi.value}</p>
            <p className="text-xs text-muted">{kpi.label}</p>
          </Card>
        ))}
      </section>

      <Card>
        <ul className="flex flex-col gap-sm">
          {rows.map((row) => (
            <li key={row.groupId} className="flex items-center justify-between text-sm">
              <span>{row.label}</span>
              <span className="flex items-center gap-sm">
                <span className="text-muted">
                  {t('rsvp.attending')}: {formatNumber(row.attending, locale)}
                </span>
                <StatusPill tone={toneFor(row.status)} label={t(`rsvp.${row.status}`)} />
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </main>
  )
}

export default RsvpDashboardPage
