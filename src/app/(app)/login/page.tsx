import { AppLink } from '@/components/app-link'
import { Card, CardTitle } from '@/components/card'
import { LoginForm } from '@/features/accounts/components/login-form'
import { I18nProvider } from '@/i18n/client'
import { getMessagesSlice, getRequestLocale, getTranslations } from '@/i18n/server'

const LoginPage = async () => {
  const locale = await getRequestLocale()
  const slice = getMessagesSlice(['accounts', 'common', 'errors'], locale)
  const t = await getTranslations(['accounts'], locale)
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-lg">
      <Card>
        <CardTitle>{t('accounts.login.title')}</CardTitle>
        <I18nProvider {...slice}>
          <LoginForm />
        </I18nProvider>
        <p className="mt-md text-sm text-muted">
          {t('accounts.login.noAccount')}{' '}
          <AppLink href="/register">{t('accounts.login.registerLink')}</AppLink>
        </p>
      </Card>
    </main>
  )
}

export default LoginPage
