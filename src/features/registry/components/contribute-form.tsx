'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Field } from '@/components/field'
import { Input } from '@/components/input'
import { recordContributionAction } from '@/features/registry/server/actions'
import { useTranslations } from '@/i18n/client'

export const ContributeForm = ({ registryItemId }: { registryItemId: string }) => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [done, setDone] = useState(false)

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    event.currentTarget.reset()
    startTransition(async () => {
      const result = await recordContributionAction({
        registryItemId,
        amountMinor: Math.round(Number(form.get('amount') ?? 0) * 100),
        message: String(form.get('message') ?? '') || undefined,
      })
      if (result.ok) {
        setDone(true)
        router.refresh()
      }
    })
  }

  if (done) return <output className="block text-sm text-success">{t('registry.thankYou')}</output>

  return (
    <form onSubmit={onSubmit} className="flex items-end gap-sm" noValidate>
      <Field id={`amt-${registryItemId}`} label={t('registry.amount')} isRequired>
        {(aria) => <Input type="number" name="amount" min="0" step="0.01" {...aria} />}
      </Field>
      <Button type="submit" variant="secondary" isBusy={pending}>
        {t('registry.contribute')}
      </Button>
    </form>
  )
}
