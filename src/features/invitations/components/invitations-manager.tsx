'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Card, CardTitle } from '@/components/card'
import { Field } from '@/components/field'
import { Select } from '@/components/input'
import {
  saveReminderRulesAction,
  sendInvitationsAction,
} from '@/features/invitations/server/actions'
import { useTranslations } from '@/i18n/client'

const DEFAULT_OFFSETS = [60, 30, 14, 7]

export const InvitationsManager = ({ weddingId }: { weddingId: string }) => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [sentCount, setSentCount] = useState<number | null>(null)
  const [remindersSaved, setRemindersSaved] = useState(false)

  const onSend = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    startTransition(async () => {
      const result = await sendInvitationsAction({
        weddingId,
        channel: String(form.get('channel') ?? 'email'),
        audience: { scope: String(form.get('audience') ?? 'all') },
      })
      if (result.ok) {
        setSentCount(result.data.sent)
        router.refresh()
      }
    })
  }

  const onSaveReminders = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const channel = String(form.get('reminder-channel') ?? 'email') as 'email' | 'whatsapp'
    const rules = DEFAULT_OFFSETS.filter((d) => form.get(`offset-${d}`) === 'on').map(
      (offsetDays) => ({
        offsetDays,
        channel,
        audience: { scope: 'pending' as const },
        isEnabled: true,
      }),
    )
    startTransition(async () => {
      const result = await saveReminderRulesAction({ weddingId, rules })
      if (result.ok) {
        setRemindersSaved(true)
        router.refresh()
      }
    })
  }

  return (
    <div className="flex flex-col gap-lg">
      <Card>
        <CardTitle>{t('invitations.send')}</CardTitle>
        <form onSubmit={onSend} className="flex flex-wrap items-end gap-md" noValidate>
          <Field id="channel" label={t('invitations.channel')}>
            {(aria) => (
              <Select name="channel" defaultValue="email" {...aria}>
                <option value="email">{t('invitations.email')}</option>
                <option value="whatsapp">{t('invitations.whatsapp')}</option>
              </Select>
            )}
          </Field>
          <Field id="audience" label={t('invitations.audience')}>
            {(aria) => (
              <Select name="audience" defaultValue="all" {...aria}>
                <option value="all">{t('invitations.audience.all')}</option>
                <option value="pending">{t('invitations.audience.pending')}</option>
                <option value="confirmed">{t('invitations.audience.confirmed')}</option>
              </Select>
            )}
          </Field>
          <Button type="submit" isBusy={pending}>
            {t('invitations.send')}
          </Button>
        </form>
        {sentCount !== null ? (
          <output className="mt-sm block text-sm text-success">
            {t('invitations.sent', { count: sentCount })}
          </output>
        ) : null}
      </Card>

      <Card>
        <CardTitle>{t('invitations.reminders')}</CardTitle>
        <p className="mb-sm text-sm text-muted">{t('invitations.reminderHint')}</p>
        <form onSubmit={onSaveReminders} className="flex flex-col gap-sm" noValidate>
          <div className="flex flex-wrap gap-md">
            {DEFAULT_OFFSETS.map((d) => (
              <label key={d} className="flex items-center gap-xs text-sm">
                <input type="checkbox" name={`offset-${d}`} defaultChecked />
                {d}
              </label>
            ))}
          </div>
          <Field id="reminder-channel" label={t('invitations.channel')}>
            {(aria) => (
              <Select name="reminder-channel" defaultValue="email" {...aria}>
                <option value="email">{t('invitations.email')}</option>
                <option value="whatsapp">{t('invitations.whatsapp')}</option>
              </Select>
            )}
          </Field>
          <Button type="submit" variant="secondary" isBusy={pending}>
            {t('invitations.saveReminders')}
          </Button>
          {remindersSaved ? <output className="block text-sm text-success">✓</output> : null}
        </form>
      </Card>
    </div>
  )
}
