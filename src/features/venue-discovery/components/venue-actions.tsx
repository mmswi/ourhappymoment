'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { Button } from '@/components/button'
import { removeSavedVenueAction, saveVenueAction } from '@/features/venue-discovery/server/actions'
import { useTranslations } from '@/i18n/client'

export const SaveVenueButton = ({ weddingId, venueId }: { weddingId: string; venueId: string }) => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  return (
    <Button
      type="button"
      variant="secondary"
      isBusy={pending}
      onClick={() =>
        startTransition(async () => {
          await saveVenueAction({ weddingId, venueId })
          router.refresh()
        })
      }
    >
      {t('venues.save')}
    </Button>
  )
}

export const RemoveSavedVenueButton = ({
  weddingId,
  savedVenueId,
}: {
  weddingId: string
  savedVenueId: string
}) => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  return (
    <Button
      type="button"
      variant="ghost"
      isBusy={pending}
      onClick={() =>
        startTransition(async () => {
          await removeSavedVenueAction({ weddingId, savedVenueId })
          router.refresh()
        })
      }
    >
      {t('venues.remove')}
    </Button>
  )
}
