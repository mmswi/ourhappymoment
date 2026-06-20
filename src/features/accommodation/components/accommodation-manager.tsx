'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { EmptyState } from '@/components/empty-state'
import { Field } from '@/components/field'
import { Input, Select } from '@/components/input'
import {
  assignRoomAction,
  createAccommodationAction,
  createRoomAction,
  deleteAccommodationAction,
  unassignAction,
} from '@/features/accommodation/server/actions'
import type { AccommodationWithRooms } from '@/features/accommodation/server/queries'
import { useTranslations } from '@/i18n/client'

type GroupOption = { id: string; label: string }

export const AccommodationManager = ({
  weddingId,
  accommodations,
  groups,
}: {
  weddingId: string
  accommodations: AccommodationWithRooms[]
  groups: GroupOption[]
}) => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const refresh = () => router.refresh()

  const onAdd = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    event.currentTarget.reset()
    startTransition(async () => {
      await createAccommodationAction({
        weddingId,
        name: String(form.get('name') ?? ''),
        type: String(form.get('type') ?? 'hotel'),
        address: String(form.get('address') ?? '') || undefined,
        capacity: form.get('capacity') ? Number(form.get('capacity')) : undefined,
      })
      refresh()
    })
  }

  const onAssign = (accommodationId: string, event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    startTransition(async () => {
      await assignRoomAction({
        kind: 'group',
        weddingId,
        accommodationId,
        guestGroupId: String(form.get('groupId') ?? ''),
        roomId: (form.get('roomId') as string) || null,
        occupancy: Number(form.get('occupancy') ?? 1),
      })
      refresh()
    })
  }

  return (
    <div className="flex flex-col gap-lg">
      <Card>
        <form onSubmit={onAdd} className="flex flex-wrap items-end gap-sm" noValidate>
          <Field id="a-name" label={t('accommodation.name')} isRequired>
            {(aria) => <Input name="name" {...aria} />}
          </Field>
          <Field id="a-type" label={t('accommodation.type')}>
            {(aria) => (
              <Select name="type" defaultValue="hotel" {...aria}>
                <option value="hotel">{t('accommodation.type.hotel')}</option>
                <option value="airbnb">{t('accommodation.type.airbnb')}</option>
                <option value="guest_house">{t('accommodation.type.guest_house')}</option>
                <option value="apartment">{t('accommodation.type.apartment')}</option>
              </Select>
            )}
          </Field>
          <Field id="a-addr" label={t('accommodation.address')}>
            {(aria) => <Input name="address" {...aria} />}
          </Field>
          <Field id="a-cap" label={t('accommodation.capacity')}>
            {(aria) => <Input type="number" name="capacity" min="1" {...aria} />}
          </Field>
          <Button type="submit" isBusy={pending}>
            {t('accommodation.add')}
          </Button>
        </form>
      </Card>

      {accommodations.length === 0 ? <EmptyState title={t('accommodation.empty')} /> : null}

      {accommodations.map(({ accommodation, rooms, assignments }) => (
        <Card key={accommodation.id}>
          <div className="flex items-center justify-between">
            <h3 className="font-medium">
              {accommodation.name}{' '}
              <span className="text-sm text-muted">
                ({t(`accommodation.type.${accommodation.type}`)})
              </span>
            </h3>
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                deleteAccommodationAction({ weddingId, accommodationId: accommodation.id }).then(
                  refresh,
                )
              }
            >
              {t('accommodation.delete')}
            </Button>
          </div>

          <ul className="my-sm flex flex-col gap-xs text-sm">
            {assignments.map((a) => (
              <li key={a.id} className="flex items-center justify-between">
                <span>
                  {a.guestGroupId ? t('accommodation.group') : 'guest'} · {a.occupancy}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => unassignAction({ weddingId, assignmentId: a.id }).then(refresh)}
                >
                  {t('accommodation.unassign')}
                </Button>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-end gap-sm">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const fd = new FormData(e.currentTarget)
                e.currentTarget.reset()
                startTransition(async () => {
                  await createRoomAction({
                    weddingId,
                    accommodationId: accommodation.id,
                    name: String(fd.get('roomName') ?? ''),
                    capacity: Number(fd.get('roomCap') ?? 2),
                  })
                  refresh()
                })
              }}
              className="flex items-end gap-sm"
              noValidate
            >
              <Field id={`r-${accommodation.id}`} label={t('accommodation.roomName')}>
                {(aria) => <Input name="roomName" {...aria} />}
              </Field>
              <Field id={`rc-${accommodation.id}`} label={t('accommodation.capacity')}>
                {(aria) => (
                  <Input type="number" name="roomCap" min="1" defaultValue="2" {...aria} />
                )}
              </Field>
              <Button type="submit" variant="secondary" isBusy={pending}>
                {t('accommodation.addRoom')}
              </Button>
            </form>
          </div>

          <form
            onSubmit={(e) => onAssign(accommodation.id, e)}
            className="mt-sm flex flex-wrap items-end gap-sm"
            noValidate
          >
            <Field id={`ag-${accommodation.id}`} label={t('accommodation.group')}>
              {(aria) => (
                <Select name="groupId" {...aria}>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field id={`ar-${accommodation.id}`} label={t('accommodation.roomName')}>
              {(aria) => (
                <Select name="roomId" defaultValue="" {...aria}>
                  <option value="">—</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field id={`ao-${accommodation.id}`} label={t('accommodation.occupancy')}>
              {(aria) => (
                <Input type="number" name="occupancy" min="1" defaultValue="2" {...aria} />
              )}
            </Field>
            <Button type="submit" variant="secondary" isBusy={pending}>
              {t('accommodation.assign')}
            </Button>
          </form>
        </Card>
      ))}
    </div>
  )
}
