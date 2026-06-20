'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Card, CardTitle } from '@/components/card'
import { Select } from '@/components/input'
import { sendSaveTheDateAction } from '@/features/save-the-date/server/actions'
import { useTranslations } from '@/i18n/client'

export const SendSaveTheDate = ({ weddingId }: { weddingId: string }) => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [sent, setSent] = useState<number | null>(null)
  const [channel, setChannel] = useState<'email' | 'whatsapp'>('email')

  const send = () =>
    startTransition(async () => {
      const result = await sendSaveTheDateAction({ weddingId, channel, audience: { scope: 'all' } })
      if (result.ok) {
        setSent(result.data.sent)
        router.refresh()
      }
    })

  return (
    <Card>
      <CardTitle>{t('saveTheDate.title')}</CardTitle>
      <div className="flex items-end gap-sm">
        <Select
          aria-label={t('saveTheDate.title')}
          value={channel}
          onChange={(e) => setChannel(e.target.value as 'email' | 'whatsapp')}
        >
          <option value="email">Email</option>
          <option value="whatsapp">WhatsApp</option>
        </Select>
        <Button type="button" isBusy={pending} onClick={send}>
          {t('saveTheDate.send')}
        </Button>
      </div>
      {sent !== null ? <output className="mt-sm block text-sm text-success">{sent}</output> : null}
    </Card>
  )
}
