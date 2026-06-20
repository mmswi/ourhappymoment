import { Card, CardTitle } from '@/components/card'
import { getCurrentUser } from '@/features/accounts/server/queries'
import { CreateWeddingForm } from '@/features/weddings/components/create-wedding-form'
import { I18nProvider } from '@/i18n/client'
import { getMessagesSlice, getRequestLocale, getTranslations } from '@/i18n/server'
import { requireUser } from '@/lib/auth/require'

const OnboardingPage = async () => {
  const userId = await requireUser()
  const user = await getCurrentUser(userId)
  const locale = await getRequestLocale({ userLocale: user?.locale })
  const slice = getMessagesSlice(['accounts', 'common', 'errors'], locale)
  const t = await getTranslations(['accounts'], locale)
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-lg">
      <Card>
        <CardTitle>{t('accounts.onboarding.title')}</CardTitle>
        <I18nProvider {...slice}>
          <CreateWeddingForm />
        </I18nProvider>
      </Card>
    </main>
  )
}

export default OnboardingPage
