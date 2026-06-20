import { notFound } from 'next/navigation'
import { AppLink } from '@/components/app-link'
import { getCurrentUser } from '@/features/accounts/server/queries'
import { CreateAgency, CrmManager } from '@/features/crm/components/crm-dashboard'
import {
  getMyOrganization,
  getRevenueOverview,
  listClients,
  listTasks,
} from '@/features/crm/server/queries'
import { I18nProvider } from '@/i18n/client'
import type { Locale } from '@/i18n/config'
import { getMessagesSlice, getRequestLocale, getTranslations } from '@/i18n/server'
import { requireUser } from '@/lib/auth/require'
import { getPrincipal } from '@/lib/auth/session'

// Planner pro-tier surface. The tier gate is org membership (billing deferred). Newlyweds/guests
// who reach here simply see the create-agency CTA — all mutations are authorizeOrg-gated.
const CrmPage = async () => {
  await requireUser()
  const principal = await getPrincipal()
  if (principal.type !== 'user') notFound()

  const user = await getCurrentUser(principal.userId)
  const locale = (await getRequestLocale({ userLocale: user?.locale })) as Locale
  const t = await getTranslations(['crm'], locale)
  const slice = getMessagesSlice(['crm', 'common', 'errors'], locale)

  const org = await getMyOrganization(principal.userId)

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-lg p-lg">
      <header>
        <AppLink href="/dashboard">← {t('crm.title')}</AppLink>
        <h1 className="mt-sm font-display text-2xl font-semibold">{t('crm.title')}</h1>
      </header>
      <I18nProvider {...slice}>
        {org ? (
          <CrmManager
            organizationId={org.id}
            clients={await listClients(org.id)}
            tasks={await listTasks(org.id)}
            revenue={await getRevenueOverview(org.id)}
            currency="RON"
            locale={locale}
          />
        ) : (
          <CreateAgency />
        )}
      </I18nProvider>
    </main>
  )
}

export default CrmPage
