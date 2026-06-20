import { AppLink } from '@/components/app-link'
import { Card, CardTitle } from '@/components/card'
import { RegisterForm } from '@/features/accounts/components/register-form'
import { I18nProvider } from '@/i18n/client'
import { getMessagesSlice, getRequestLocale, getTranslations } from '@/i18n/server'

const RegisterPage = async () => {
  const locale = await getRequestLocale()
  const slice = getMessagesSlice(['accounts', 'common', 'errors'], locale)
  const t = await getTranslations(['accounts'], locale)
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-lg">
      <Card>
        <CardTitle>{t('accounts.register.title')}</CardTitle>
        <I18nProvider {...slice}>
          <RegisterForm locale={locale} />
        </I18nProvider>
        <p className="mt-md text-sm text-muted">
          {t('accounts.register.haveAccount')}{' '}
          <AppLink href="/login">{t('accounts.register.loginLink')}</AppLink>
        </p>
      </Card>
    </main>
  )
}

export default RegisterPage
