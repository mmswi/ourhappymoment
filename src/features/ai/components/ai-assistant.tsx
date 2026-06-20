'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Card, CardTitle } from '@/components/card'
import { EmptyState } from '@/components/empty-state'
import { Field } from '@/components/field'
import { Input, Select, Textarea } from '@/components/input'
import { StatusPill } from '@/components/status-pill'
import {
  applyGenerationAction,
  discardGenerationAction,
  requestGenerationAction,
} from '@/features/ai/server/actions'
import type { AiGenerationRow } from '@/features/ai/server/queries'
import { useTranslations } from '@/i18n/client'

const KINDS = [
  'invitation_text',
  'story',
  'rsvp_questions',
  'website_copy',
  'faq',
  'reminder_message',
] as const

const STATUS_TONE: Record<string, 'neutral' | 'success' | 'warning' | 'danger'> = {
  queued: 'neutral',
  generating: 'warning',
  ready: 'success',
  applied: 'success',
  failed: 'danger',
}

export const AiAssistant = ({
  weddingId,
  generations,
}: {
  weddingId: string
  generations: AiGenerationRow[]
}) => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const refresh = () => router.refresh()

  const onGenerate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    startTransition(async () => {
      await requestGenerationAction({
        weddingId,
        kind: String(form.get('kind') ?? 'invitation_text'),
        locale: String(form.get('locale') ?? 'ro'),
        brief: {
          tone: String(form.get('tone') ?? '') || undefined,
          freeText: String(form.get('details') ?? '') || undefined,
        },
      })
      refresh()
    })
  }

  return (
    <div className="flex flex-col gap-lg">
      <Card>
        <form onSubmit={onGenerate} className="flex flex-col gap-sm" noValidate>
          <div className="flex flex-wrap items-end gap-sm">
            <Field id="ai-kind" label={t('ai.kind')}>
              {(aria) => (
                <Select name="kind" defaultValue="invitation_text" {...aria}>
                  {KINDS.map((k) => (
                    <option key={k} value={k}>
                      {t(`ai.kind.${k}`)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field id="ai-locale" label={t('ai.locale')}>
              {(aria) => (
                <Select name="locale" defaultValue="ro" {...aria}>
                  <option value="ro">RO</option>
                  <option value="en">EN</option>
                </Select>
              )}
            </Field>
            <Field id="ai-tone" label={t('ai.tone')}>
              {(aria) => <Input name="tone" {...aria} />}
            </Field>
          </div>
          <Field id="ai-details" label={t('ai.details')}>
            {(aria) => <Textarea name="details" {...aria} />}
          </Field>
          <Button type="submit" isBusy={pending} className="self-start">
            {t('ai.generate')}
          </Button>
        </form>
      </Card>

      <section className="flex flex-col gap-md">
        <CardTitle>{t('ai.drafts')}</CardTitle>
        {generations.length === 0 ? <EmptyState title={t('ai.empty')} /> : null}
        {generations.map((gen) => (
          <Card key={gen.id}>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-sm">
                <span className="font-medium">{t(`ai.kind.${gen.kind}`)}</span>
                <span className="text-xs text-muted">{gen.locale.toUpperCase()}</span>
                <StatusPill
                  tone={STATUS_TONE[gen.status] ?? 'neutral'}
                  label={t(`ai.status.${gen.status}`)}
                />
              </span>
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  discardGenerationAction({ weddingId, generationId: gen.id }).then(refresh)
                }
              >
                {t('ai.discard')}
              </Button>
            </div>
            {gen.output ? (
              <p className="mt-sm whitespace-pre-line text-sm text-foreground">{gen.output}</p>
            ) : null}
            {gen.status === 'ready' && gen.kind === 'website_copy' ? (
              <Button
                type="button"
                variant="secondary"
                className="mt-sm"
                isBusy={pending}
                onClick={() =>
                  startTransition(async () => {
                    await applyGenerationAction({
                      weddingId,
                      generationId: gen.id,
                      sectionType: 'story',
                    })
                    refresh()
                  })
                }
              >
                {t('ai.apply')}
              </Button>
            ) : null}
          </Card>
        ))}
      </section>
    </div>
  )
}
