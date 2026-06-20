'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { Button } from '@/components/button'
import { logoutAction } from '@/features/accounts/server/actions'
import { useTranslations } from '@/i18n/client'

export const LogoutButton = () => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const onClick = () => {
    startTransition(async () => {
      await logoutAction()
      router.push('/login')
      router.refresh()
    })
  }
  return (
    <Button type="button" variant="ghost" isBusy={pending} onClick={onClick}>
      {t('accounts.logout')}
    </Button>
  )
}
