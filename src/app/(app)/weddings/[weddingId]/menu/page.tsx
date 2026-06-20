import { notFound } from 'next/navigation'
import { AppLink } from '@/components/app-link'
import { Card, CardTitle } from '@/components/card'
import { getCurrentUser } from '@/features/accounts/server/queries'
import { MenuManager } from '@/features/menu/components/menu-manager'
import { getMenuSummary, listDietaryNotes, listMenus } from '@/features/menu/server/queries'
import { getWeddingForPrincipal } from '@/features/weddings/server/queries'
import { I18nProvider } from '@/i18n/client'
import { formatNumber } from '@/i18n/format'
import { getMessagesSlice, getRequestLocale, getTranslations } from '@/i18n/server'
import { authorizeMember } from '@/lib/auth/access'
import { requireUser } from '@/lib/auth/require'
import { getPrincipal } from '@/lib/auth/session'

type PageProps = { params: Promise<{ weddingId: string }> }

const MenuPage = async ({ params }: PageProps) => {
  await requireUser()
  const { weddingId } = await params
  const access = await authorizeMember(weddingId, 'menu.manage')
  if (!access.ok) notFound()

  const principal = await getPrincipal()
  const wedding = await getWeddingForPrincipal({ principal, weddingId })
  if (!wedding.ok) notFound()

  const user = principal.type === 'user' ? await getCurrentUser(principal.userId) : null
  const locale = await getRequestLocale({ userLocale: user?.locale })
  const t = await getTranslations(['menu'], locale)
  const [menus, summary, dietary] = await Promise.all([
    listMenus(weddingId),
    getMenuSummary(weddingId),
    listDietaryNotes(weddingId),
  ])
  const slice = getMessagesSlice(['menu', 'common', 'errors'], locale)

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-lg p-lg">
      <header>
        <AppLink href={`/weddings/${weddingId}`}>← {wedding.data.coupleNames}</AppLink>
        <h1 className="mt-sm font-display text-2xl font-semibold">{t('menu.title')}</h1>
      </header>

      <I18nProvider {...slice}>
        <MenuManager weddingId={weddingId} menus={menus} />
      </I18nProvider>

      <Card>
        <CardTitle>{t('menu.summary')}</CardTitle>
        <table className="w-full text-sm">
          <caption className="sr-only">{t('menu.summary')}</caption>
          <tbody>
            {summary.lines.map((line) => (
              <tr key={line.menuId} className="border-border border-b">
                <th scope="row" className="py-xs text-left font-normal">
                  {line.name}
                </th>
                <td className="py-xs text-right">{formatNumber(line.count, locale)}</td>
              </tr>
            ))}
            <tr className="border-border border-b">
              <th scope="row" className="py-xs text-left font-normal text-muted">
                {t('menu.unassigned')}
              </th>
              <td className="py-xs text-right">{formatNumber(summary.unassigned, locale)}</td>
            </tr>
            <tr>
              <th scope="row" className="py-xs text-left font-semibold">
                {t('menu.totalAttending')}
              </th>
              <td className="py-xs text-right font-semibold">
                {formatNumber(summary.totalAttending, locale)}
              </td>
            </tr>
          </tbody>
        </table>
      </Card>

      {dietary.length > 0 ? (
        <Card>
          <CardTitle>{t('menu.dietaryNotes')}</CardTitle>
          <ul className="flex flex-col gap-xs text-sm">
            {dietary.map((note) => (
              <li key={`${note.name}-${note.dietary}`}>
                <span className="font-medium">{note.name}:</span> {note.dietary}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </main>
  )
}

export default MenuPage
