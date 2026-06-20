'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { EmptyState } from '@/components/empty-state'
import { Field } from '@/components/field'
import { Input, Select } from '@/components/input'
import { useAnnounce } from '@/components/live-region'
import { StatusPill } from '@/components/status-pill'
import {
  addTimelineEventAction,
  deleteTimelineEventAction,
  reorderTimelineAction,
} from '@/features/timeline/server/actions'
import type { TimelineEventRow } from '@/features/timeline/server/queries'
import { useTranslations } from '@/i18n/client'

const KINDS = [
  'ceremony',
  'welcome_drinks',
  'dinner',
  'first_dance',
  'cake',
  'bouquet_toss',
  'custom',
] as const

export const TimelineBuilder = ({
  weddingId,
  events,
}: {
  weddingId: string
  events: TimelineEventRow[]
}) => {
  const t = useTranslations()
  const router = useRouter()
  const announce = useAnnounce()
  const [pending, startTransition] = useTransition()
  const refresh = () => router.refresh()

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= events.length) return
    const ids = events.map((e) => e.id)
    const tmp = ids[index] as string
    ids[index] = ids[target] as string
    ids[target] = tmp
    const moved = events[index]
    startTransition(async () => {
      await reorderTimelineAction({ weddingId, orderedIds: ids })
      if (moved) announce(`${moved.title} → ${target + 1}/${events.length}`)
      refresh()
    })
  }

  const onAdd = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    event.currentTarget.reset()
    startTransition(async () => {
      await addTimelineEventAction({
        weddingId,
        title: String(form.get('title') ?? ''),
        timeOfDay: String(form.get('time') ?? ''),
        kind: String(form.get('kind') ?? 'custom'),
        visibility: String(form.get('visibility') ?? 'public'),
      })
      refresh()
    })
  }

  return (
    <div className="flex flex-col gap-lg">
      <Card>
        <form onSubmit={onAdd} className="flex flex-wrap items-end gap-sm" noValidate>
          <Field id="ev-title" label={t('timeline.eventTitle')} isRequired>
            {(aria) => <Input name="title" {...aria} />}
          </Field>
          <Field id="ev-time" label={t('timeline.time')}>
            {(aria) => <Input name="time" placeholder="16:00" {...aria} />}
          </Field>
          <Field id="ev-kind" label={t('timeline.kind')}>
            {(aria) => (
              <Select name="kind" defaultValue="custom" {...aria}>
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t(`timeline.kind.${k}`)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field id="ev-vis" label={t('timeline.visibility')}>
            {(aria) => (
              <Select name="visibility" defaultValue="public" {...aria}>
                <option value="public">{t('timeline.public')}</option>
                <option value="planner_only">{t('timeline.plannerOnly')}</option>
              </Select>
            )}
          </Field>
          <Button type="submit" isBusy={pending}>
            {t('timeline.add')}
          </Button>
        </form>
      </Card>

      {events.length === 0 ? <EmptyState title={t('timeline.empty')} /> : null}

      <ol className="flex flex-col gap-sm">
        {events.map((ev, index) => (
          <li key={ev.id}>
            <Card className="flex items-center justify-between">
              <span className="flex items-center gap-sm">
                <span className="text-sm text-muted">{ev.timeOfDay ?? ''}</span>
                <span className="font-medium">{ev.title}</span>
                {ev.visibility === 'planner_only' ? (
                  <StatusPill tone="warning" label={t('timeline.plannerOnly')} />
                ) : null}
              </span>
              <span className="flex gap-xs">
                <Button type="button" variant="ghost" onClick={() => move(index, -1)}>
                  {t('timeline.moveUp')}
                </Button>
                <Button type="button" variant="ghost" onClick={() => move(index, 1)}>
                  {t('timeline.moveDown')}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    deleteTimelineEventAction({ weddingId, eventId: ev.id }).then(refresh)
                  }
                >
                  {t('timeline.delete')}
                </Button>
              </span>
            </Card>
          </li>
        ))}
      </ol>
    </div>
  )
}
