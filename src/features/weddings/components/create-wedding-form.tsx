'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Field } from '@/components/field'
import { Input } from '@/components/input'
import { createWeddingAction } from '@/features/weddings/server/actions'
import { useTranslations } from '@/i18n/client'

export const CreateWeddingForm = () => {
  const t = useTranslations()
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    const formData = new FormData(event.currentTarget)
    const raw = Object.fromEntries(formData)
    startTransition(async () => {
      const result = await createWeddingAction({
        coupleNames: raw.coupleNames,
        ...(raw.eventDate ? { eventDate: raw.eventDate } : {}),
      })
      if (result.ok) {
        router.push(`/weddings/${result.data.id}`)
        router.refresh()
        return
      }
      setError(t(result.error.message))
    })
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-md" noValidate>
      <Field id="coupleNames" label={t('accounts.onboarding.coupleNames')} isRequired>
        {(aria) => <Input name="coupleNames" placeholder="Mihai & Andreea" {...aria} />}
      </Field>
      <Field id="eventDate" label={t('accounts.onboarding.eventDate')}>
        {(aria) => <Input type="date" name="eventDate" {...aria} />}
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <Button type="submit" isBusy={pending}>
        {t('accounts.onboarding.submit')}
      </Button>
    </form>
  )
}
