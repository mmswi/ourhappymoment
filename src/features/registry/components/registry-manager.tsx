'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { EmptyState } from '@/components/empty-state'
import { Field } from '@/components/field'
import { Input, Select } from '@/components/input'
import {
  archiveRegistryItemAction,
  createRegistryItemAction,
} from '@/features/registry/server/actions'
import type { RegistryItemRow } from '@/features/registry/server/queries'
import { useTranslations } from '@/i18n/client'
import type { Locale } from '@/i18n/config'
import { formatMoney } from '@/i18n/format'

export const RegistryManager = ({
  weddingId,
  items,
  currency,
  locale,
}: {
  weddingId: string
  items: RegistryItemRow[]
  currency: string
  locale: Locale
}) => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const money = (m: number) => formatMoney({ amountMinor: m, currency, locale })

  const onAdd = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const target = form.get('target')
    event.currentTarget.reset()
    setError(null)
    startTransition(async () => {
      const result = await createRegistryItemAction({
        weddingId,
        kind: String(form.get('kind') ?? 'cash'),
        title: String(form.get('title') ?? ''),
        ...(target ? { targetMinor: Math.round(Number(target) * 100) } : {}),
      })
      if (result.ok) router.refresh()
      else setError(t(result.error.message))
    })
  }

  return (
    <div className="flex flex-col gap-lg">
      <Card>
        <form onSubmit={onAdd} className="flex flex-wrap items-end gap-sm" noValidate>
          <Field id="r-title" label={t('registry.itemTitle')} isRequired>
            {(aria) => <Input name="title" {...aria} />}
          </Field>
          <Field id="r-kind" label={t('registry.kind')}>
            {(aria) => (
              <Select name="kind" defaultValue="cash" {...aria}>
                <option value="cash">{t('registry.kind.cash')}</option>
                <option value="gift">{t('registry.kind.gift')}</option>
                <option value="honeymoon_fund">{t('registry.kind.honeymoon_fund')}</option>
              </Select>
            )}
          </Field>
          <Field id="r-target" label={t('registry.target')}>
            {(aria) => <Input type="number" name="target" min="0" step="0.01" {...aria} />}
          </Field>
          <Button type="submit" isBusy={pending}>
            {t('registry.addItem')}
          </Button>
        </form>
        {error ? (
          <p role="alert" className="mt-sm text-sm text-danger">
            {error}
          </p>
        ) : null}
      </Card>

      {items.length === 0 ? <EmptyState title={t('registry.empty')} /> : null}

      {items.map((item) => (
        <Card key={item.id} className="flex items-center justify-between">
          <span>
            <span className="font-medium">{item.title}</span>{' '}
            <span className="text-sm text-muted">({t(`registry.kind.${item.kind}`)})</span>
            {item.targetMinor ? (
              <span className="ml-sm text-sm text-muted">
                {money(item.receivedMinor)} {t('registry.of')} {money(item.targetMinor)}
              </span>
            ) : (
              <span className="ml-sm text-sm text-muted">{money(item.receivedMinor)}</span>
            )}
          </span>
          <Button
            type="button"
            variant="ghost"
            onClick={() =>
              archiveRegistryItemAction({ weddingId, itemId: item.id }).then(() => router.refresh())
            }
          >
            {t('registry.archive')}
          </Button>
        </Card>
      ))}
    </div>
  )
}
