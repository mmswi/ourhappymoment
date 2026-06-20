'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { EmptyState } from '@/components/empty-state'
import { Field } from '@/components/field'
import { Input, Select } from '@/components/input'
import { StatusPill } from '@/components/status-pill'
import {
  addGuestAction,
  addGuestGroupAction,
  deleteGuestAction,
  deleteGuestGroupAction,
} from '@/features/guests/server/actions'
import type { GuestGroupWithGuests } from '@/features/guests/server/queries'
import { useTranslations } from '@/i18n/client'

export const GuestManager = ({
  weddingId,
  groups,
}: {
  weddingId: string
  groups: GuestGroupWithGuests[]
}) => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const run = (work: () => Promise<{ ok: boolean; error?: { message: string } }>) => {
    setError(null)
    startTransition(async () => {
      const result = await work()
      if (result.ok) router.refresh()
      else if (result.error) setError(t(result.error.message))
    })
  }

  const onAddGroup = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const label = String(form.get('label') ?? '')
    event.currentTarget.reset()
    run(() => addGuestGroupAction({ weddingId, label }))
  }

  const onAddGuest = (groupId: string, event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    event.currentTarget.reset()
    run(() =>
      addGuestAction({
        weddingId,
        guestGroupId: groupId,
        firstName: String(form.get('firstName') ?? ''),
        lastName: String(form.get('lastName') ?? ''),
        ageBand: String(form.get('ageBand') ?? 'adult'),
      }),
    )
  }

  return (
    <div className="flex flex-col gap-lg">
      <Card>
        <form onSubmit={onAddGroup} className="flex items-end gap-md" noValidate>
          <div className="flex-1">
            <Field id="new-group" label={t('guests.groupLabel')} isRequired>
              {(aria) => <Input name="label" placeholder="Familia Popescu" {...aria} />}
            </Field>
          </div>
          <Button type="submit" isBusy={pending}>
            {t('guests.addGroup')}
          </Button>
        </form>
        {error ? (
          <p role="alert" className="mt-sm text-sm text-danger">
            {error}
          </p>
        ) : null}
      </Card>

      {groups.length === 0 ? <EmptyState title={t('guests.empty')} /> : null}

      {groups.map((group) => (
        <Card key={group.id}>
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-semibold">{group.label}</h3>
              <p className="text-xs text-muted">
                {t('guests.invitationCode')}: {group.invitationCode}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              onClick={() => run(() => deleteGuestGroupAction({ weddingId, groupId: group.id }))}
            >
              {t('guests.delete')}
            </Button>
          </div>

          <ul className="my-md flex flex-col gap-xs">
            {group.guests.map((guest) => (
              <li key={guest.id} className="flex items-center justify-between text-sm">
                <span>
                  {guest.firstName} {guest.lastName}{' '}
                  <span className="text-muted">({t(`guests.${guest.ageBand}`)})</span>
                </span>
                <span className="flex items-center gap-sm">
                  {guest.isAttending === true ? (
                    <StatusPill tone="success" label={t('guests.attending')} />
                  ) : (
                    <StatusPill tone="neutral" label={t('guests.pending')} />
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => run(() => deleteGuestAction({ weddingId, guestId: guest.id }))}
                  >
                    ✕
                  </Button>
                </span>
              </li>
            ))}
          </ul>

          <form
            onSubmit={(e) => onAddGuest(group.id, e)}
            className="flex flex-wrap items-end gap-sm"
            noValidate
          >
            <Field id={`fn-${group.id}`} label={t('guests.firstName')} isRequired>
              {(aria) => <Input name="firstName" {...aria} />}
            </Field>
            <Field id={`ln-${group.id}`} label={t('guests.lastName')} isRequired>
              {(aria) => <Input name="lastName" {...aria} />}
            </Field>
            <Field id={`ab-${group.id}`} label={t('guests.ageBand')}>
              {(aria) => (
                <Select name="ageBand" defaultValue="adult" {...aria}>
                  <option value="adult">{t('guests.adult')}</option>
                  <option value="child">{t('guests.child')}</option>
                </Select>
              )}
            </Field>
            <Button type="submit" variant="secondary" isBusy={pending}>
              {t('guests.addGuest')}
            </Button>
          </form>
        </Card>
      ))}
    </div>
  )
}
