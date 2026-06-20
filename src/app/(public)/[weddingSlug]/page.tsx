import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AppLink } from '@/components/app-link'
import { Card } from '@/components/card'
import { getPublicTimeline } from '@/features/timeline/server/queries'
import { getPublicSite, type PublicSite } from '@/features/website/server/queries'
import { formatDate } from '@/i18n/format'
import { getRequestLocale, getTranslations } from '@/i18n/server'

type PageProps = { params: Promise<{ weddingSlug: string }> }

// Section content for the active locale, with ro fallback.
type SectionContent = Record<string, unknown>
const localized = (
  content: Record<string, Record<string, unknown>> | null,
  locale: string,
): SectionContent => content?.[locale] ?? content?.ro ?? {}

const str = (value: unknown): string | null => (typeof value === 'string' && value ? value : null)

export const generateMetadata = async ({ params }: PageProps): Promise<Metadata> => {
  const { weddingSlug } = await params
  const site = await getPublicSite(weddingSlug)
  const indexable = site.canRender && site.isIndexable
  return {
    title: site.canRender ? site.coupleNames : 'ourhappymoment',
    robots: indexable ? undefined : { index: false, follow: false },
  }
}

const daysUntil = (eventDate: string | null): number | null => {
  if (!eventDate) return null
  const ms = new Date(eventDate).getTime() - Date.now()
  return Math.max(0, Math.ceil(ms / (24 * 3600 * 1000)))
}

const PublicWeddingPage = async ({ params }: PageProps) => {
  const { weddingSlug } = await params
  const site: PublicSite = await getPublicSite(weddingSlug)
  if (!site.canRender) notFound()

  const locale = await getRequestLocale()
  const t = await getTranslations(['website', 'rsvp', 'timeline'], locale)
  const days = daysUntil(site.eventDate)
  const schedule = await getPublicTimeline(site.weddingId)

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-xl p-lg">
      <header className="flex flex-col items-center gap-md py-2xl text-center">
        <h1 className="font-display text-4xl font-semibold">{site.coupleNames}</h1>
        {site.eventDate ? (
          <p className="text-muted">{formatDate({ utc: new Date(site.eventDate), locale })}</p>
        ) : null}
        {days !== null ? (
          <p className="text-accent">{t('website.public.daysLeft', { count: days })}</p>
        ) : null}
        <div className="mt-md flex gap-md">
          <AppLink
            href={`/${site.slug}/rsvp`}
            className="rounded-md bg-accent px-lg py-md text-accent-foreground no-underline"
          >
            {t('website.public.accept')}
          </AppLink>
          <AppLink
            href={`/${site.slug}/rsvp`}
            className="rounded-md border border-border px-lg py-md no-underline"
          >
            {t('website.public.decline')}
          </AppLink>
        </div>
      </header>

      {site.sections
        .filter((section) => section.type !== 'hero')
        .map((section) => {
          const content = localized(section.content, locale)
          const headline = str(content.headline)
          const body = str(content.body) ?? str(content.text)
          const hasContent = headline || body
          if (!hasContent) return null
          return (
            <Card key={section.type}>
              {headline ? (
                <h2 className="mb-sm font-display text-2xl">{headline}</h2>
              ) : (
                <h2 className="mb-sm font-display text-2xl">
                  {t(`website.section.${section.type}`)}
                </h2>
              )}
              {body ? <p className="whitespace-pre-line text-foreground">{body}</p> : null}
            </Card>
          )
        })}

      {schedule.length > 0 ? (
        <Card>
          <h2 className="mb-sm font-display text-2xl">{t('timeline.title')}</h2>
          <ol className="flex flex-col gap-xs">
            {schedule.map((item) => (
              <li key={item.id} className="flex gap-md text-sm">
                <span className="w-16 text-muted">{item.timeOfDay ?? ''}</span>
                <span>{item.title}</span>
              </li>
            ))}
          </ol>
        </Card>
      ) : null}
    </main>
  )
}

export default PublicWeddingPage
