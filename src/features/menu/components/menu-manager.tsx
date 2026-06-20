'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useState, useTransition } from 'react'
import { Button } from '@/components/button'
import { Card } from '@/components/card'
import { EmptyState } from '@/components/empty-state'
import { Field } from '@/components/field'
import { Input, Select } from '@/components/input'
import { createMenuAction, deleteMenuAction } from '@/features/menu/server/actions'
import type { MenuRow } from '@/features/menu/server/queries'
import { useTranslations } from '@/i18n/client'

const KINDS = ['standard', 'vegetarian', 'vegan', 'child', 'custom'] as const

export const MenuManager = ({ weddingId, menus }: { weddingId: string; menus: MenuRow[] }) => {
  const t = useTranslations()
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const run = (work: () => Promise<{ ok: boolean; error?: { message: string } }>) => {
    setError(null)
    startTransition(async () => {
      const result = await work()
      if (result.ok) router.refresh()
      else if (result.error) setError(t(result.error.message))
    })
  }

  const onCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    event.currentTarget.reset()
    run(() =>
      createMenuAction({
        weddingId,
        name: String(form.get('name') ?? ''),
        kind: String(form.get('kind') ?? 'standard'),
      }),
    )
  }

  return (
    <div className="flex flex-col gap-md">
      <Card>
        <form onSubmit={onCreate} className="flex flex-wrap items-end gap-sm" noValidate>
          <Field id="menu-name" label={t('menu.name')} isRequired>
            {(aria) => <Input name="name" {...aria} />}
          </Field>
          <Field id="menu-kind" label={t('menu.kind')}>
            {(aria) => (
              <Select name="kind" defaultValue="standard" {...aria}>
                {KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {t(`menu.kind.${kind}`)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Button type="submit" isBusy={pending}>
            {t('menu.addMenu')}
          </Button>
        </form>
        {error ? (
          <p role="alert" className="mt-sm text-sm text-danger">
            {error}
          </p>
        ) : null}
      </Card>

      {menus.length === 0 ? <EmptyState title={t('menu.empty')} /> : null}

      <ul className="flex flex-col gap-sm">
        {menus.map((menu) => (
          <li key={menu.id}>
            <Card className="flex items-center justify-between">
              <span>
                <span className="font-medium">{menu.name}</span>{' '}
                <span className="text-sm text-muted">({t(`menu.kind.${menu.kind}`)})</span>
              </span>
              <Button
                type="button"
                variant="ghost"
                onClick={() => run(() => deleteMenuAction({ weddingId, menuId: menu.id }))}
              >
                {t('menu.delete')}
              </Button>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  )
}
