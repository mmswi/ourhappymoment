import { notFound } from 'next/navigation'
import { AppLink } from '@/components/app-link'
import { Card } from '@/components/card'
import { buildIcs } from '@/features/save-the-date/domain/calendar'
import {
  getSaveTheDateLanding,
  isValidInvitationCode,
} from '@/features/save-the-date/server/queries'
import { formatDate } from '@/i18n/format'
import { getRequestLocale, getTranslations } from '@/i18n/server'

type PageProps = {
  params: Promise<{ weddingSlug: string }>
  searchParams: Promise<{ code?: string }>
}

const SaveTheDatePage = async ({ params, searchParams }: PageProps) => {
  const { weddingSlug } = await params
  const { code } = await searchParams
  const landing = await getSaveTheDateLanding(weddingSlug)
  if (!landing.found) notFound()

  // Published → public; otherwise require a valid invitation code (pre-publish gate).
  const allowed =
    landing.isPublished || (code ? await isValidInvitationCode(landing.weddingId, code) : false)
  if (!allowed) notFound()

  const locale = await getRequestLocale()
  const t = await getTranslations(['saveTheDate'], locale)

  const ics = landing.eventDate
    ? buildIcs({
        coupleNames: landing.coupleNames,
        eventDate: new Date(landing.eventDate),
        url: `/${landing.slug}`,
        uid: `std-${landing.weddingId}`,
      })
    : null
  const icsHref = ics ? `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}` : null

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-lg p-lg text-center">
      <Card className="w-full">
        <p className="text-sm uppercase tracking-widest text-muted">{t('saveTheDate.title')}</p>
        <h1 className="my-md font-display text-4xl font-semibold">{landing.coupleNames}</h1>
        {landing.eventDate ? (
          <p className="text-xl text-accent">
            {formatDate({ utc: new Date(landing.eventDate), locale })}
          </p>
        ) : null}
        <p className="mt-md text-muted">{t('saveTheDate.teaser')}</p>
        {icsHref ? (
          <p className="mt-lg">
            <AppLink href={icsHref}>{t('saveTheDate.addToCalendar')}</AppLink>
          </p>
        ) : null}
      </Card>
    </main>
  )
}

export default SaveTheDatePage
