import { notFound } from 'next/navigation'
import { AppLink } from '@/components/app-link'
import { getCurrentUser } from '@/features/accounts/server/queries'
import { WebsiteEditor } from '@/features/website/components/website-editor'
import { seedDefaultSite } from '@/features/website/server/mutations'
import { getEditorSite } from '@/features/website/server/queries'
import { getWeddingForPrincipal } from '@/features/weddings/server/queries'
import { I18nProvider } from '@/i18n/client'
import { getMessagesSlice, getRequestLocale, getTranslations } from '@/i18n/server'
import { authorizeMember } from '@/lib/auth/access'
import { requireUser } from '@/lib/auth/require'
import { getPrincipal } from '@/lib/auth/session'

type PageProps = { params: Promise<{ weddingId: string }> }

const WebsiteEditorPage = async ({ params }: PageProps) => {
  await requireUser()
  const { weddingId } = await params
  const access = await authorizeMember(weddingId, 'wedding.edit')
  if (!access.ok) notFound()

  const principal = await getPrincipal()
  const wedding = await getWeddingForPrincipal({ principal, weddingId })
  if (!wedding.ok) notFound()

  // Defensive: ensure the seeded sections exist (the wedding.created handler also does this).
  let sections = await getEditorSite(weddingId)
  if (sections.length === 0) {
    await seedDefaultSite(weddingId)
    sections = await getEditorSite(weddingId)
  }

  const user = principal.type === 'user' ? await getCurrentUser(principal.userId) : null
  const locale = await getRequestLocale({ userLocale: user?.locale })
  const t = await getTranslations(['website'], locale)
  const slice = getMessagesSlice(['website', 'common', 'errors'], locale)

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-lg p-lg">
      <header>
        <AppLink href={`/weddings/${weddingId}`}>← {wedding.data.coupleNames}</AppLink>
        <h1 className="mt-sm font-display text-2xl font-semibold">{t('website.editor.title')}</h1>
        <AppLink href={`/${wedding.data.slug}`} isExternal className="text-sm">
          /{wedding.data.slug}
        </AppLink>
      </header>
      <I18nProvider {...slice}>
        <WebsiteEditor weddingId={weddingId} sections={sections} />
      </I18nProvider>
    </main>
  )
}

export default WebsiteEditorPage
