'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Card, CardTitle } from '@/components/card'
import { Field } from '@/components/field'
import { Input, Textarea } from '@/components/input'
import { publishSiteAction, saveSectionAction } from '@/features/website/server/actions'
import type { EditorSection } from '@/features/website/server/queries'
import { useTranslations } from '@/i18n/client'

type DraftContent = { headline: string; body: string }
type Draft = { isVisible: boolean; ro: DraftContent; en: DraftContent }

const toDraft = (section: EditorSection): Draft => {
  const content = (section.content ?? {}) as Record<string, Record<string, unknown>>
  const pick = (loc: string): DraftContent => ({
    headline: String(content[loc]?.headline ?? ''),
    body: String(content[loc]?.body ?? ''),
  })
  return { isVisible: section.isVisible, ro: pick('ro'), en: pick('en') }
}

export const WebsiteEditor = ({
  weddingId,
  sections,
}: {
  weddingId: string
  sections: EditorSection[]
}) => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(sections.map((s) => [s.type, toDraft(s)])),
  )
  const [publishedSlug, setPublishedSlug] = useState<string | null>(null)

  const update = (type: string, patch: Partial<Draft>) =>
    setDrafts((prev) => ({ ...prev, [type]: { ...prev[type], ...patch } as Draft }))

  const save = (type: string) => {
    const draft = drafts[type]
    if (!draft) return
    startTransition(async () => {
      await saveSectionAction({
        weddingId,
        type,
        isVisible: draft.isVisible,
        content: { ro: draft.ro, en: draft.en },
      })
      router.refresh()
    })
  }

  const publish = () => {
    startTransition(async () => {
      const result = await publishSiteAction({ weddingId })
      if (result.ok) {
        setPublishedSlug(result.data.slug)
        router.refresh()
      }
    })
  }

  return (
    <div className="flex flex-col gap-md">
      <Card className="flex items-center justify-between">
        <span>{publishedSlug ? `${t('website.editor.published')}: /${publishedSlug}` : ''}</span>
        <Button type="button" isBusy={pending} onClick={publish}>
          {t('website.editor.publish')}
        </Button>
      </Card>

      {sections.map((section) => {
        const draft = drafts[section.type]
        if (!draft) return null
        return (
          <Card key={section.id}>
            <CardTitle>{t(`website.section.${section.type}`)}</CardTitle>
            <label className="mb-sm flex items-center gap-sm text-sm">
              <input
                type="checkbox"
                checked={draft.isVisible}
                onChange={(e) => update(section.type, { isVisible: e.target.checked })}
              />
              {t('website.editor.visible')}
            </label>
            <Field id={`ro-h-${section.id}`} label={`${t('website.editor.headline')} (RO)`}>
              {(aria) => (
                <Input
                  value={draft.ro.headline}
                  onChange={(e) =>
                    update(section.type, { ro: { ...draft.ro, headline: e.target.value } })
                  }
                  {...aria}
                />
              )}
            </Field>
            <Field id={`ro-b-${section.id}`} label={`${t('website.editor.body')} (RO)`}>
              {(aria) => (
                <Textarea
                  value={draft.ro.body}
                  onChange={(e) =>
                    update(section.type, { ro: { ...draft.ro, body: e.target.value } })
                  }
                  {...aria}
                />
              )}
            </Field>
            <Field id={`en-h-${section.id}`} label={`${t('website.editor.headline')} (EN)`}>
              {(aria) => (
                <Input
                  value={draft.en.headline}
                  onChange={(e) =>
                    update(section.type, { en: { ...draft.en, headline: e.target.value } })
                  }
                  {...aria}
                />
              )}
            </Field>
            <Button
              type="button"
              variant="secondary"
              isBusy={pending}
              className="mt-sm"
              onClick={() => save(section.type)}
            >
              {t('website.editor.save')}
            </Button>
          </Card>
        )
      })}
    </div>
  )
}
