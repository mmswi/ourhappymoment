'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { Field } from '@/components/field'
import { Fieldset } from '@/components/fieldset'
import { Input, Select, Textarea } from '@/components/input'
import { submitRsvpAction } from '@/features/rsvp/server/actions'
import type { RsvpForGroup } from '@/features/rsvp/server/queries'
import { useTranslations } from '@/i18n/client'

export type MenuOption = { id: string; name: string }
type PersonState = { isAttending: boolean; menuId: string | null; dietary: string }

export const RsvpForm = ({ initial, menus }: { initial: RsvpForGroup; menus: MenuOption[] }) => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<null | 'confirmed' | 'declined'>(null)

  const [people, setPeople] = useState<Record<string, PersonState>>(() =>
    Object.fromEntries(
      initial.guests.map((g) => [
        g.id,
        { isAttending: g.isAttending ?? true, menuId: g.menuId, dietary: g.dietary ?? '' },
      ]),
    ),
  )
  const [needsAccommodation, setNeedsAccommodation] = useState(initial.needsAccommodation)
  const [needsTransport, setNeedsTransport] = useState(initial.needsTransport)
  const [message, setMessage] = useState(initial.message ?? '')

  const setPerson = (id: string, patch: Partial<PersonState>) =>
    setPeople((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } as PersonState }))

  const submit = (decision: 'accept' | 'decline') => {
    setError(null)
    startTransition(async () => {
      const result = await submitRsvpAction({
        decision,
        message: message || undefined,
        needsAccommodation,
        needsTransport,
        guests:
          decision === 'accept'
            ? initial.guests.map((g) => ({
                guestId: g.id,
                isAttending: people[g.id]?.isAttending ?? false,
                ageBand: g.ageBand, // couple-managed; carried through, not guest-edited
                menuId: people[g.id]?.menuId ?? null,
                dietary: people[g.id]?.dietary || undefined,
              }))
            : undefined,
      })
      if (result.ok) {
        setDone(result.data.status as 'confirmed' | 'declined')
        router.refresh()
        return
      }
      setError(t(result.error.message))
    })
  }

  if (done) {
    return (
      <Card>
        <h2 className="font-display text-xl">
          {done === 'confirmed' ? t('rsvp.thankYou') : t('rsvp.thankYouDeclined')}
        </h2>
        {/* TODO(16/a11y): move focus here + announce via LiveRegion on submit. */}
        <output className="sr-only">
          {done === 'confirmed' ? t('rsvp.thankYou') : t('rsvp.thankYouDeclined')}
        </output>
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-md">
      {initial.guests.map((guest) => (
        <Fieldset key={guest.id} legend={`${guest.firstName} ${guest.lastName}`}>
          <label className="flex items-center gap-sm text-sm">
            <input
              type="checkbox"
              checked={people[guest.id]?.isAttending ?? false}
              onChange={(e) => setPerson(guest.id, { isAttending: e.target.checked })}
            />
            {t('rsvp.attending')}
          </label>
          {menus.length > 0 ? (
            <Field id={`menu-${guest.id}`} label={t('rsvp.menu')}>
              {(aria) => (
                <Select
                  value={people[guest.id]?.menuId ?? ''}
                  onChange={(e) => setPerson(guest.id, { menuId: e.target.value || null })}
                  {...aria}
                >
                  <option value="">{t('menu.none')}</option>
                  {menus.map((menu) => (
                    <option key={menu.id} value={menu.id}>
                      {menu.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          ) : null}
          <Field id={`diet-${guest.id}`} label={t('rsvp.dietary')}>
            {(aria) => (
              <Input
                value={people[guest.id]?.dietary ?? ''}
                onChange={(e) => setPerson(guest.id, { dietary: e.target.value })}
                {...aria}
              />
            )}
          </Field>
        </Fieldset>
      ))}

      <label className="flex items-center gap-sm text-sm">
        <input
          type="checkbox"
          checked={needsAccommodation}
          onChange={(e) => setNeedsAccommodation(e.target.checked)}
        />
        {t('rsvp.accommodation')}
      </label>
      <label className="flex items-center gap-sm text-sm">
        <input
          type="checkbox"
          checked={needsTransport}
          onChange={(e) => setNeedsTransport(e.target.checked)}
        />
        {t('rsvp.transport')}
      </label>

      <Field id="rsvp-message" label={t('rsvp.message')}>
        {(aria) => (
          <Textarea value={message} onChange={(e) => setMessage(e.target.value)} {...aria} />
        )}
      </Field>

      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}

      <div className="flex gap-md">
        <Button type="button" isBusy={pending} onClick={() => submit('accept')}>
          {t('rsvp.accept')}
        </Button>
        <Button
          type="button"
          variant="secondary"
          isBusy={pending}
          onClick={() => submit('decline')}
        >
          {t('rsvp.decline')}
        </Button>
      </div>
    </div>
  )
}
