import { notFound } from 'next/navigation'
import { AppLink } from '@/components/app-link'
import { getCurrentUser } from '@/features/accounts/server/queries'
import { TimelineBuilder } from '@/features/timeline/components/timeline-builder'
import { listTimelineForPlanner } from '@/features/timeline/server/queries'
import { getWeddingForPrincipal } from '@/features/weddings/server/queries'
import { I18nProvider } from '@/i18n/client'
import { getMessagesSlice, getRequestLocale, getTranslations } from '@/i18n/server'
import { authorizeMember } from '@/lib/auth/access'
import { requireUser } from '@/lib/auth/require'
import { getPrincipal } from '@/lib/auth/session'

type PageProps = { params: Promise<{ weddingId: string }> }

const TimelinePage = async ({ params }: PageProps) => {
  await requireUser()
  const { weddingId } = await params
  const access = await authorizeMember(weddingId, 'timeline.manage')
  if (!access.ok) notFound()

  const principal = await getPrincipal()
  const wedding = await getWeddingForPrincipal({ principal, weddingId })
  if (!wedding.ok) notFound()

  const user = principal.type === 'user' ? await getCurrentUser(principal.userId) : null
  const locale = await getRequestLocale({ userLocale: user?.locale })
  const t = await getTranslations(['timeline'], locale)
  const events = await listTimelineForPlanner(weddingId)
  const slice = getMessagesSlice(['timeline', 'common', 'errors'], locale)

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-lg p-lg">
      <header>
        <AppLink href={`/weddings/${weddingId}`}>← {wedding.data.coupleNames}</AppLink>
        <h1 className="mt-sm font-display text-2xl font-semibold">{t('timeline.title')}</h1>
      </header>
      <I18nProvider {...slice}>
        <TimelineBuilder weddingId={weddingId} events={events} />
      </I18nProvider>
    </main>
  )
}

export default TimelinePage
