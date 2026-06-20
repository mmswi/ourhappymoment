import { notFound } from 'next/navigation'
import { Card, CardTitle } from '@/components/card'
import { EmptyState } from '@/components/empty-state'
import { listFeed } from '@/features/gallery/server/queries'
import { getWeddingBasicsById } from '@/features/weddings/server/queries'
import { getRequestLocale, getTranslations } from '@/i18n/server'
import { getPrincipal } from '@/lib/auth/session'

type PageProps = { params: Promise<{ weddingSlug: string }> }

// Guest feed: approved media for the guest's own wedding (session-scoped). Image rendering via
// next/image from the public bucket lands with task 10's R2 adapter; here we list approved items.
const GuestGalleryPage = async ({ params }: PageProps) => {
  const { weddingSlug } = await params
  const principal = await getPrincipal()
  if (principal.type !== 'guest') notFound()

  const basics = await getWeddingBasicsById(principal.weddingId)
  if (!basics || basics.slug !== weddingSlug) notFound()

  const locale = await getRequestLocale({ weddingLocale: basics.defaultLocale })
  const t = await getTranslations(['gallery'], locale)
  const feed = await listFeed(principal.weddingId, 48)

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-lg p-lg">
      <CardTitle>{t('gallery.title')}</CardTitle>
      <p className="text-sm text-muted">{t('gallery.uploadNote')}</p>
      {feed.length === 0 ? (
        <EmptyState title={t('gallery.feedEmpty')} />
      ) : (
        <ul className="grid grid-cols-2 gap-md sm:grid-cols-3">
          {feed.map((photo) => (
            <li key={photo.id}>
              <Card className="text-xs">{photo.caption ?? photo.type}</Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

export default GuestGalleryPage
