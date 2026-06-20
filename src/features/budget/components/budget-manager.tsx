'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Card, CardTitle } from '@/components/card'
import { EmptyState } from '@/components/empty-state'
import { Field } from '@/components/field'
import { Input } from '@/components/input'
import { StatusPill } from '@/components/status-pill'
import {
  createCategoryAction,
  createItemAction,
  deleteCategoryAction,
  deleteItemAction,
} from '@/features/budget/server/actions'
import type { BudgetView, ItemRow } from '@/features/budget/server/queries'
import { useTranslations } from '@/i18n/client'
import type { Locale } from '@/i18n/config'
import { formatMoney } from '@/i18n/format'

const DEFAULT_KEYS = new Set([
  'venue',
  'food',
  'music',
  'photography',
  'flowers',
  'accommodation',
  'other',
])

export const BudgetManager = ({
  weddingId,
  view,
  currency,
  locale,
}: {
  weddingId: string
  view: BudgetView
  currency: string
  locale: Locale
}) => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const money = (minor: number) => formatMoney({ amountMinor: minor, currency, locale })
  const refresh = () => router.refresh()
  const catLabel = (name: string) => (DEFAULT_KEYS.has(name) ? t(`budget.category.${name}`) : name)

  const onAddCategory = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    event.currentTarget.reset()
    startTransition(async () => {
      await createCategoryAction({ weddingId, name: String(form.get('name') ?? '') })
      refresh()
    })
  }

  const onAddItem = (categoryId: string, event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    event.currentTarget.reset()
    startTransition(async () => {
      await createItemAction({
        weddingId,
        budgetCategoryId: categoryId,
        name: String(form.get('name') ?? ''),
        plannedMinor: Math.round(Number(form.get('planned') ?? 0) * 100),
        actualMinor: Math.round(Number(form.get('actual') ?? 0) * 100),
      })
      refresh()
    })
  }

  const { overview, itemsByCategory } = view

  return (
    <div className="flex flex-col gap-lg">
      <Card className="flex flex-wrap items-center justify-between gap-md">
        <span>
          {t('budget.planned')}: {money(overview.totalPlannedMinor)} · {t('budget.actual')}:{' '}
          {money(overview.totalActualMinor)} · {t('budget.remaining')}:{' '}
          {money(overview.totalRemainingMinor)}
        </span>
        {overview.isOverBudget ? <StatusPill tone="danger" label={t('budget.overBudget')} /> : null}
      </Card>

      <Card>
        <form onSubmit={onAddCategory} className="flex items-end gap-sm" noValidate>
          <Field id="cat-name" label={t('budget.categoryName')} isRequired>
            {(aria) => <Input name="name" {...aria} />}
          </Field>
          <Button type="submit" isBusy={pending}>
            {t('budget.addCategory')}
          </Button>
        </form>
      </Card>

      {overview.categories.length === 0 ? <EmptyState title={t('budget.empty')} /> : null}

      {overview.categories.map((category) => {
        const items: ItemRow[] = itemsByCategory[category.id] ?? []
        return (
          <Card key={category.id}>
            <div className="flex items-center justify-between">
              <CardTitle>{catLabel(category.name)}</CardTitle>
              <span className="flex items-center gap-sm text-sm text-muted">
                {t('budget.planned')}: {money(category.plannedMinor)} · {t('budget.actual')}:{' '}
                {money(category.actualMinor)} · {t('budget.remaining')}:{' '}
                {money(category.remainingMinor)}
                {category.isOverBudget ? (
                  <StatusPill tone="danger" label={t('budget.overBudget')} />
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    deleteCategoryAction({ weddingId, categoryId: category.id }).then(refresh)
                  }
                >
                  {t('budget.delete')}
                </Button>
              </span>
            </div>

            <ul className="my-sm flex flex-col gap-xs text-sm">
              {items.map((item) => (
                <li key={item.id} className="flex items-center justify-between">
                  <span>
                    {item.name}{' '}
                    {item.vendorId ? (
                      <span className="text-xs text-muted">({t('budget.fromVendor')})</span>
                    ) : null}
                  </span>
                  <span className="flex items-center gap-sm">
                    {money(item.plannedMinor)} / {money(item.actualMinor)}
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => deleteItemAction({ weddingId, itemId: item.id }).then(refresh)}
                    >
                      ✕
                    </Button>
                  </span>
                </li>
              ))}
            </ul>

            <form
              onSubmit={(e) => onAddItem(category.id, e)}
              className="flex flex-wrap items-end gap-sm"
              noValidate
            >
              <Field id={`i-${category.id}`} label={t('budget.itemName')} isRequired>
                {(aria) => <Input name="name" {...aria} />}
              </Field>
              <Field id={`ip-${category.id}`} label={t('budget.planned')}>
                {(aria) => <Input type="number" name="planned" min="0" step="0.01" {...aria} />}
              </Field>
              <Field id={`ia-${category.id}`} label={t('budget.actual')}>
                {(aria) => <Input type="number" name="actual" min="0" step="0.01" {...aria} />}
              </Field>
              <Button type="submit" variant="secondary" isBusy={pending}>
                {t('budget.addItem')}
              </Button>
            </form>
          </Card>
        )
      })}
    </div>
  )
}
