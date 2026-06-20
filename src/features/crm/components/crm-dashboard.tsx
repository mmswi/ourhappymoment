'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useTransition } from 'react'
import { Button } from '@/components/button'
import { Card, CardTitle } from '@/components/card'
import { EmptyState } from '@/components/empty-state'
import { Field } from '@/components/field'
import { Input } from '@/components/input'
import { StatusPill } from '@/components/status-pill'
import type { RevenueTotals } from '@/features/crm/domain/revenue-math'
import {
  completeTaskAction,
  createClientAction,
  createOrganizationAction,
  createTaskAction,
} from '@/features/crm/server/actions'
import type { ClientRow, TaskRow } from '@/features/crm/server/queries'
import { useTranslations } from '@/i18n/client'
import type { Locale } from '@/i18n/config'
import { formatMoney } from '@/i18n/format'

export const CreateAgency = () => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const onCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    startTransition(async () => {
      await createOrganizationAction({ name: String(form.get('name') ?? '') })
      router.refresh()
    })
  }
  return (
    <Card>
      <CardTitle>{t('crm.createAgency')}</CardTitle>
      <p className="mb-sm text-sm text-muted">{t('crm.gate')}</p>
      <form onSubmit={onCreate} className="flex items-end gap-sm" noValidate>
        <Field id="org-name" label={t('crm.agencyName')} isRequired>
          {(aria) => <Input name="name" {...aria} />}
        </Field>
        <Button type="submit" isBusy={pending}>
          {t('crm.create')}
        </Button>
      </form>
    </Card>
  )
}

export const CrmManager = ({
  organizationId,
  clients,
  tasks,
  revenue,
  currency,
  locale,
}: {
  organizationId: string
  clients: ClientRow[]
  tasks: TaskRow[]
  revenue: RevenueTotals
  currency: string
  locale: Locale
}) => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const money = (m: number) => formatMoney({ amountMinor: m, currency, locale })

  const onAddClient = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    event.currentTarget.reset()
    startTransition(async () => {
      await createClientAction({
        organizationId,
        displayName: String(form.get('displayName') ?? ''),
        contractValueMinor: Math.round(Number(form.get('contractValue') ?? 0) * 100),
      })
      router.refresh()
    })
  }

  const onAddTask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    event.currentTarget.reset()
    startTransition(async () => {
      await createTaskAction({ organizationId, title: String(form.get('title') ?? '') })
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-lg">
      <Card className="flex flex-wrap gap-lg">
        <span>
          {t('crm.contracted')}: <strong>{money(revenue.contractedMinor)}</strong>
        </span>
        <span>
          {t('crm.collected')}: <strong>{money(revenue.collectedMinor)}</strong>
        </span>
        <span>
          {t('crm.outstanding')}: <strong>{money(revenue.outstandingMinor)}</strong>
        </span>
      </Card>

      <Card>
        <CardTitle>{t('crm.clients')}</CardTitle>
        <form onSubmit={onAddClient} className="mb-sm flex flex-wrap items-end gap-sm" noValidate>
          <Field id="c-name" label={t('crm.clientName')} isRequired>
            {(aria) => <Input name="displayName" {...aria} />}
          </Field>
          <Field id="c-val" label={t('crm.contractValue')}>
            {(aria) => <Input type="number" name="contractValue" min="0" step="0.01" {...aria} />}
          </Field>
          <Button type="submit" isBusy={pending}>
            {t('crm.addClient')}
          </Button>
        </form>
        {clients.length === 0 ? <EmptyState title={t('crm.empty')} /> : null}
        <ul className="flex flex-col gap-xs text-sm">
          {clients.map((c) => (
            <li key={c.id} className="flex items-center justify-between">
              <span>{c.displayName}</span>
              <span className="text-muted">
                {money(c.collectedMinor)} / {money(c.contractValueMinor)}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <CardTitle>{t('crm.tasks')}</CardTitle>
        <form onSubmit={onAddTask} className="mb-sm flex items-end gap-sm" noValidate>
          <Field id="t-title" label={t('crm.taskTitle')} isRequired>
            {(aria) => <Input name="title" {...aria} />}
          </Field>
          <Button type="submit" variant="secondary" isBusy={pending}>
            {t('crm.addTask')}
          </Button>
        </form>
        <ul className="flex flex-col gap-xs text-sm">
          {tasks.map((task) => (
            <li key={task.id} className="flex items-center justify-between">
              <span className="flex items-center gap-sm">
                {task.title}
                {task.status === 'done' ? (
                  <StatusPill tone="success" label={t('crm.done')} />
                ) : null}
              </span>
              {task.status !== 'done' ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    completeTaskAction({ organizationId, taskId: task.id }).then(() =>
                      router.refresh(),
                    )
                  }
                >
                  {t('crm.complete')}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
