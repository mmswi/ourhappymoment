'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { Button } from '@/components/button'
import { Card, CardTitle } from '@/components/card'
import { StatusPill } from '@/components/status-pill'
import { requestPredictionAction } from '@/features/ai-prediction/server/actions'
import type { PredictionRow } from '@/features/ai-prediction/server/queries'
import { useTranslations } from '@/i18n/client'
import type { Locale } from '@/i18n/config'
import { formatDate, formatNumber } from '@/i18n/format'

const CONFIDENCE_TONE: Record<string, 'neutral' | 'success' | 'warning'> = {
  low: 'warning',
  medium: 'neutral',
  high: 'success',
}

export const PredictionPanel = ({
  weddingId,
  prediction,
  locale,
}: {
  weddingId: string
  prediction: PredictionRow | null
  locale: Locale
}) => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const num = (n: number) => formatNumber(n, locale)

  const refresh = () =>
    startTransition(async () => {
      await requestPredictionAction({ weddingId })
      router.refresh()
    })

  return (
    <Card>
      <div className="flex items-center justify-between">
        <CardTitle>{t('prediction.title')}</CardTitle>
        <Button type="button" variant="secondary" isBusy={pending} onClick={refresh}>
          {t('prediction.refresh')}
        </Button>
      </div>
      <p className="mb-sm text-xs text-muted">{t('prediction.disclaimer')}</p>

      {prediction ? (
        <div className="flex flex-col gap-xs text-sm">
          <p>
            <span className="font-medium">{t('prediction.expected')}:</span>{' '}
            {num(prediction.expectedMin)}–{num(prediction.expectedMax)} ({t('prediction.point')}{' '}
            {num(prediction.expectedPoint)})
          </p>
          <p>
            {t('prediction.noShow')}: {num(prediction.noShowProbabilityPercent)}%
          </p>
          <p className="flex items-center gap-sm">
            {t('prediction.confidence')}:{' '}
            <StatusPill
              tone={CONFIDENCE_TONE[prediction.confidence] ?? 'neutral'}
              label={t(`prediction.confidence.${prediction.confidence}`)}
            />
          </p>
          <p className="text-xs text-muted">
            {t('prediction.asOf')}: {formatDate({ utc: prediction.computedAt, locale })}
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted">{t('prediction.none')}</p>
      )}
    </Card>
  )
}
