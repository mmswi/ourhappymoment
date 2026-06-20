'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Card, CardTitle } from '@/components/card'
import { EmptyState } from '@/components/empty-state'
import { StatusPill } from '@/components/status-pill'
import {
  moderatePhotoAction,
  requestGalleryExportAction,
  setModerationModeAction,
} from '@/features/gallery/server/actions'
import type { PhotoRow } from '@/features/gallery/server/queries'
import { useTranslations } from '@/i18n/client'

export const GalleryModerator = ({
  weddingId,
  mode,
  pending,
  approved,
}: {
  weddingId: string
  mode: 'auto' | 'manual'
  pending: PhotoRow[]
  approved: PhotoRow[]
}) => {
  const t = useTranslations()
  const router = useRouter()
  const [busy, startTransition] = useTransition()
  const [exported, setExported] = useState(false)

  const run = (fn: () => Promise<unknown>) =>
    startTransition(async () => {
      await fn()
      router.refresh()
    })

  return (
    <div className="flex flex-col gap-lg">
      <Card className="flex flex-wrap items-center justify-between gap-md">
        <span className="flex items-center gap-sm">
          {t('gallery.mode')}:
          <Button
            type="button"
            variant={mode === 'auto' ? 'primary' : 'secondary'}
            onClick={() => run(() => setModerationModeAction({ weddingId, mode: 'auto' }))}
          >
            {t('gallery.auto')}
          </Button>
          <Button
            type="button"
            variant={mode === 'manual' ? 'primary' : 'secondary'}
            onClick={() => run(() => setModerationModeAction({ weddingId, mode: 'manual' }))}
          >
            {t('gallery.manual')}
          </Button>
        </span>
        <Button
          type="button"
          variant="secondary"
          isBusy={busy}
          onClick={() =>
            run(async () => {
              await requestGalleryExportAction({ weddingId })
              setExported(true)
            })
          }
        >
          {t('gallery.requestExport')}
        </Button>
      </Card>
      {exported ? (
        <output className="block text-sm text-success">{t('gallery.exportRequested')}</output>
      ) : null}

      <Card>
        <CardTitle>{t('gallery.pending')}</CardTitle>
        {pending.length === 0 ? <EmptyState title={t('gallery.empty')} /> : null}
        <ul className="flex flex-col gap-sm">
          {pending.map((photo) => (
            <li key={photo.id} className="flex items-center justify-between text-sm">
              <span>{photo.caption ?? photo.storageKey}</span>
              <span className="flex gap-sm">
                <Button
                  type="button"
                  isBusy={busy}
                  onClick={() =>
                    run(() =>
                      moderatePhotoAction({ weddingId, photoId: photo.id, decision: 'approve' }),
                    )
                  }
                >
                  {t('gallery.approve')}
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  isBusy={busy}
                  onClick={() =>
                    run(() =>
                      moderatePhotoAction({ weddingId, photoId: photo.id, decision: 'reject' }),
                    )
                  }
                >
                  {t('gallery.reject')}
                </Button>
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <CardTitle>{t('gallery.approved')}</CardTitle>
        <ul className="flex flex-col gap-xs text-sm">
          {approved.map((photo) => (
            <li key={photo.id} className="flex items-center justify-between">
              <span>{photo.caption ?? photo.storageKey}</span>
              <StatusPill tone="success" label={t('gallery.approved')} />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
