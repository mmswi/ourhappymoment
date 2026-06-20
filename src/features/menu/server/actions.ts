'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createMenu, deleteMenu, updateMenu } from '@/features/menu/server/mutations'
import { createMenuSchema, updateMenuSchema } from '@/features/menu/validation'
import { authorizeMember } from '@/lib/auth/access'
import { withAction } from '@/lib/observability/action-wrapper'
import { type ActionResult, conflict, invalid, notFound, ok } from '@/lib/observability/result'
import { invalidateRsvp } from '@/lib/redis/cache'

const refreshMenu = async (weddingId: string): Promise<void> => {
  await invalidateRsvp(weddingId) // also clears cache:menu-summary
  revalidatePath(`/weddings/${weddingId}/menu`)
}

export const createMenuAction = async (raw: unknown): Promise<ActionResult<{ id: string }>> =>
  withAction('menu.create', async () => {
    const parsed = createMenuSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'menu.manage')
    if (!access.ok) return access.error
    const menu = await createMenu(parsed.data)
    await refreshMenu(parsed.data.weddingId)
    return ok({ id: menu.id })
  })

export const updateMenuAction = async (raw: unknown): Promise<ActionResult<{ updated: true }>> =>
  withAction('menu.update', async () => {
    const parsed = updateMenuSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'menu.manage')
    if (!access.ok) return access.error
    const didUpdate = await updateMenu(parsed.data)
    if (!didUpdate) return notFound()
    await refreshMenu(parsed.data.weddingId)
    return ok({ updated: true })
  })

const deleteMenuActionSchema = z.object({ weddingId: z.uuid(), menuId: z.uuid() })
export const deleteMenuAction = async (raw: unknown): Promise<ActionResult<{ deleted: true }>> =>
  withAction('menu.delete', async () => {
    const parsed = deleteMenuActionSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'menu.manage')
    if (!access.ok) return access.error
    const result = await deleteMenu(parsed.data.weddingId, parsed.data.menuId)
    if (!result.ok) {
      return result.reason === 'referenced' ? conflict('errors.menu.referenced') : notFound()
    }
    await refreshMenu(parsed.data.weddingId)
    return ok({ deleted: true })
  })
