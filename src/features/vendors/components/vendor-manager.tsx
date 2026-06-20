'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Card, CardTitle } from '@/components/card'
import { EmptyState } from '@/components/empty-state'
import { Field } from '@/components/field'
import { Input, Select } from '@/components/input'
import {
  addVendorAction,
  deleteVendorAction,
  recordPaymentAction,
} from '@/features/vendors/server/actions'
import type { CurrencySummary, VendorWithFinancials } from '@/features/vendors/server/queries'
import { useTranslations } from '@/i18n/client'
import type { Locale } from '@/i18n/config'
import { formatMoney } from '@/i18n/format'

const CATEGORIES = [
  'photography',
  'videography',
  'dj_band',
  'flowers',
  'decor',
  'cake',
  'makeup',
  'hair',
  'transportation',
  'other',
] as const

export const VendorManager = ({
  weddingId,
  vendors,
  summary,
  currency,
  locale,
}: {
  weddingId: string
  vendors: VendorWithFinancials[]
  summary: CurrencySummary[]
  currency: string
  locale: Locale
}) => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const money = (minor: number) => formatMoney({ amountMinor: minor, currency, locale })

  const onAdd = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    event.currentTarget.reset()
    startTransition(async () => {
      await addVendorAction({
        weddingId,
        category: String(form.get('category') ?? 'other'),
        name: String(form.get('name') ?? ''),
        contractValueMinor: Math.round(Number(form.get('contractValue') ?? 0) * 100),
      })
      router.refresh()
    })
  }

  const onRecord = (vendorId: string, event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    event.currentTarget.reset()
    startTransition(async () => {
      await recordPaymentAction({
        weddingId,
        vendorId,
        amountMinor: Math.round(Number(form.get('amount') ?? 0) * 100),
        markPaid: form.get('markPaid') === 'on',
      })
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-lg">
      <Card>
        <CardTitle>{t('vendors.summary')}</CardTitle>
        {summary.map((s) => (
          <p key={s.currency} className="text-sm">
            {t('vendors.committed')}: {money(s.committed)} · {t('vendors.paid')}: {money(s.paid)} ·{' '}
            {t('vendors.remaining')}: {money(s.remaining)} · {t('vendors.overdue')}:{' '}
            {money(s.overdue)}
          </p>
        ))}
      </Card>

      <Card>
        <form onSubmit={onAdd} className="flex flex-wrap items-end gap-sm" noValidate>
          <Field id="v-name" label={t('vendors.name')} isRequired>
            {(aria) => <Input name="name" {...aria} />}
          </Field>
          <Field id="v-cat" label={t('vendors.category')}>
            {(aria) => (
              <Select name="category" defaultValue="other" {...aria}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(`vendors.category.${c}`)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field id="v-val" label={t('vendors.contractValue')}>
            {(aria) => <Input type="number" name="contractValue" min="0" step="0.01" {...aria} />}
          </Field>
          <Button type="submit" isBusy={pending}>
            {t('vendors.add')}
          </Button>
        </form>
      </Card>

      {vendors.length === 0 ? <EmptyState title={t('vendors.empty')} /> : null}

      {vendors.map(({ vendor, paidMinor, remainingMinor }) => (
        <Card key={vendor.id}>
          <div className="flex items-center justify-between">
            <h3 className="font-medium">
              {vendor.name}{' '}
              <span className="text-sm text-muted">
                ({t(`vendors.category.${vendor.category}`)})
              </span>
            </h3>
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                deleteVendorAction({ weddingId, vendorId: vendor.id }).then(() => router.refresh())
              }
            >
              {t('vendors.delete')}
            </Button>
          </div>
          <p className="text-sm text-muted">
            {t('vendors.contractValue')}: {money(vendor.contractValueMinor)} · {t('vendors.paid')}:{' '}
            {money(paidMinor)} · {t('vendors.remaining')}: {money(remainingMinor)}
          </p>
          <form
            onSubmit={(e) => onRecord(vendor.id, e)}
            className="mt-sm flex flex-wrap items-end gap-sm"
            noValidate
          >
            <Field id={`pay-${vendor.id}`} label={t('vendors.amount')}>
              {(aria) => <Input type="number" name="amount" min="0" step="0.01" {...aria} />}
            </Field>
            <label className="flex items-center gap-xs text-sm">
              <input type="checkbox" name="markPaid" />
              {t('vendors.markPaid')}
            </label>
            <Button type="submit" variant="secondary" isBusy={pending}>
              {t('vendors.recordPayment')}
            </Button>
          </form>
        </Card>
      ))}
    </div>
  )
}
