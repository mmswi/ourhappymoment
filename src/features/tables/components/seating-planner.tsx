'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Card, CardTitle } from '@/components/card'
import { EmptyState } from '@/components/empty-state'
import { Field } from '@/components/field'
import { Input, Select } from '@/components/input'
import { useAnnounce } from '@/components/live-region'
import {
  assignSeatAction,
  createTableAction,
  deleteTableAction,
} from '@/features/tables/server/actions'
import type { SeatingPlan } from '@/features/tables/server/queries'
import { useTranslations } from '@/i18n/client'

// Keyboard-first planner (a11y headline requirement). Select a guest, then "Seat here" on a table;
// every change is announced via the LiveRegion. Drag-drop is a future enhancement (TODO 20).
export const SeatingPlanner = ({ weddingId, plan }: { weddingId: string; plan: SeatingPlan }) => {
  const t = useTranslations()
  const announce = useAnnounce()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [selectedGuestId, setSelectedGuestId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const guestName = (id: string): string => {
    const all = [...plan.unseated, ...plan.tables.flatMap((tb) => tb.seated)]
    const g = all.find((x) => x.id === id)
    return g ? `${g.firstName} ${g.lastName}` : ''
  }

  const seat = (tableId: string, tableName: string) => {
    if (!selectedGuestId) return
    const name = guestName(selectedGuestId)
    setError(null)
    startTransition(async () => {
      const result = await assignSeatAction({ weddingId, guestId: selectedGuestId, tableId })
      if (result.ok) {
        announce(t('tables.seatedAt', { name, table: tableName }))
        setSelectedGuestId(null)
        router.refresh()
      } else {
        setError(t(result.error.message))
        announce(t(result.error.message), 'assertive')
      }
    })
  }

  const unseat = (guestId: string) => {
    const name = guestName(guestId)
    startTransition(async () => {
      const result = await assignSeatAction({ weddingId, guestId, tableId: null })
      if (result.ok) {
        announce(t('tables.removedFrom', { name }))
        router.refresh()
      }
    })
  }

  const onCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    event.currentTarget.reset()
    startTransition(async () => {
      await createTableAction({
        weddingId,
        name: String(form.get('name') ?? ''),
        capacity: String(form.get('capacity') ?? '8'),
        kind: String(form.get('kind') ?? 'regular'),
      })
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-lg">
      <Card>
        <form onSubmit={onCreate} className="flex flex-wrap items-end gap-sm" noValidate>
          <Field id="t-name" label={t('tables.name')} isRequired>
            {(aria) => <Input name="name" {...aria} />}
          </Field>
          <Field id="t-cap" label={t('tables.capacity')}>
            {(aria) => <Input type="number" name="capacity" defaultValue="8" min="1" {...aria} />}
          </Field>
          <Field id="t-kind" label={t('tables.kind')}>
            {(aria) => (
              <Select name="kind" defaultValue="regular" {...aria}>
                <option value="regular">{t('tables.kind.regular')}</option>
                <option value="couple">{t('tables.kind.couple')}</option>
                <option value="vip">{t('tables.kind.vip')}</option>
              </Select>
            )}
          </Field>
          <Button type="submit" isBusy={pending}>
            {t('tables.addTable')}
          </Button>
        </form>
        {error ? (
          <p role="alert" className="mt-sm text-sm text-danger">
            {error}
          </p>
        ) : null}
      </Card>

      <div className="grid gap-lg md:grid-cols-[1fr_2fr]">
        <Card>
          <CardTitle>{t('tables.unseated')}</CardTitle>
          <ul className="flex flex-col gap-xs" aria-label={t('tables.unseated')}>
            {plan.unseated.map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  aria-pressed={selectedGuestId === g.id}
                  onClick={() => setSelectedGuestId(g.id)}
                  className={`w-full rounded-md px-sm py-xs text-left text-sm ${
                    selectedGuestId === g.id
                      ? 'bg-accent text-accent-foreground'
                      : 'hover:bg-surface-muted'
                  }`}
                >
                  {g.firstName} {g.lastName}
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <div className="flex flex-col gap-md">
          {plan.tables.length === 0 ? <EmptyState title={t('tables.empty')} /> : null}
          {plan.tables.map((table) => {
            const isFull = table.seated.length >= table.capacity
            return (
              <Card key={table.id}>
                <div className="flex items-center justify-between">
                  <h3 className="font-medium">
                    {table.name}{' '}
                    <span className="text-sm text-muted">
                      ({table.seated.length}/{table.capacity}) · {t(`tables.kind.${table.kind}`)}
                    </span>
                  </h3>
                  <span className="flex gap-sm">
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={!selectedGuestId || isFull}
                      isBusy={pending}
                      onClick={() => seat(table.id, table.name)}
                    >
                      {isFull ? t('tables.full') : t('tables.seat')}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() =>
                        deleteTableAction({ weddingId, tableId: table.id }).then(() =>
                          router.refresh(),
                        )
                      }
                    >
                      {t('tables.delete')}
                    </Button>
                  </span>
                </div>
                <ul className="mt-sm flex flex-col gap-xs">
                  {table.seated.map((g) => (
                    <li key={g.id} className="flex items-center justify-between text-sm">
                      <span>
                        {g.firstName} {g.lastName}
                      </span>
                      <Button type="button" variant="ghost" onClick={() => unseat(g.id)}>
                        {t('tables.unseat')}
                      </Button>
                    </li>
                  ))}
                </ul>
              </Card>
            )
          })}
        </div>
      </div>
    </div>
  )
}
