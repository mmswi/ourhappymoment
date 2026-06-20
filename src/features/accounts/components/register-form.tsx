'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Field } from '@/components/field'
import { Input } from '@/components/input'
import { registerAction } from '@/features/accounts/server/actions'
import { useTranslations } from '@/i18n/client'

export const RegisterForm = ({ locale }: { locale: string }) => {
  const t = useTranslations()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    const formData = new FormData(event.currentTarget)
    startTransition(async () => {
      const result = await registerAction({ ...Object.fromEntries(formData), locale })
      if (result.ok) {
        router.push('/onboarding')
        router.refresh()
        return
      }
      setError(t(result.error.message))
    })
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-md" noValidate>
      <Field id="name" label={t('accounts.register.name')} isRequired>
        {(aria) => <Input name="name" autoComplete="name" {...aria} />}
      </Field>
      <Field id="email" label={t('accounts.register.email')} isRequired>
        {(aria) => <Input type="email" name="email" autoComplete="email" {...aria} />}
      </Field>
      <Field
        id="password"
        label={t('accounts.register.password')}
        hint="min. 10, litere + cifre"
        isRequired
      >
        {(aria) => <Input type="password" name="password" autoComplete="new-password" {...aria} />}
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button type="submit" isBusy={pending}>
        {t('accounts.register.submit')}
      </Button>
    </form>
  )
}
