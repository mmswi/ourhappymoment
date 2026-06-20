'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Field } from '@/components/field'
import { Input } from '@/components/input'
import { loginAction } from '@/features/accounts/server/actions'
import { useTranslations } from '@/i18n/client'

export const LoginForm = () => {
  const t = useTranslations()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    const formData = new FormData(event.currentTarget)
    startTransition(async () => {
      const result = await loginAction(Object.fromEntries(formData))
      if (result.ok) {
        router.push('/dashboard')
        router.refresh()
        return
      }
      setError(t(result.error.message))
    })
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-md" noValidate>
      <Field id="email" label={t('accounts.login.email')} isRequired>
        {(aria) => <Input type="email" name="email" autoComplete="email" {...aria} />}
      </Field>
      <Field id="password" label={t('accounts.login.password')} isRequired>
        {(aria) => (
          <Input type="password" name="password" autoComplete="current-password" {...aria} />
        )}
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button type="submit" isBusy={pending}>
        {t('accounts.login.submit')}
      </Button>
    </form>
  )
}
