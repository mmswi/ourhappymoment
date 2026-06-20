'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import {
  createCategory,
  createItem,
  deleteCategory,
  deleteItem,
} from '@/features/budget/server/mutations'
import { budgetCategorySchema, budgetItemSchema } from '@/features/budget/validation'
import { getWeddingCurrency } from '@/features/weddings/server/queries'
import { authorizeMember } from '@/lib/auth/access'
import { emit } from '@/lib/events/emit'
import { withAction } from '@/lib/observability/action-wrapper'
import { type ActionResult, invalid, notFound, ok } from '@/lib/observability/result'
import { invalidate } from '@/lib/redis/cache'
import { cacheKey } from '@/lib/redis/keys'

const refresh = async (weddingId: string): Promise<void> => {
  await invalidate([cacheKey.analytics(weddingId, 'budgetStatus')])
  revalidatePath(`/weddings/${weddingId}/budget`)
}

export const createCategoryAction = async (raw: unknown): Promise<ActionResult<{ id: string }>> =>
  withAction('budget.createCategory', async () => {
    const parsed = budgetCategorySchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'budget.manage')
    if (!access.ok) return access.error
    const currency = (await getWeddingCurrency(parsed.data.weddingId)) ?? 'RON'
    const id = await createCategory(parsed.data, currency)
    await emit('budget.updated', { weddingId: parsed.data.weddingId })
    await refresh(parsed.data.weddingId)
    return ok({ id })
  })

const deleteCategorySchema = z.object({ weddingId: z.uuid(), categoryId: z.uuid() })
export const deleteCategoryAction = async (
  raw: unknown,
): Promise<ActionResult<{ deleted: true }>> =>
  withAction('budget.deleteCategory', async () => {
    const parsed = deleteCategorySchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'budget.manage')
    if (!access.ok) return access.error
    const didDelete = await deleteCategory(parsed.data.weddingId, parsed.data.categoryId)
    if (!didDelete) return notFound()
    await emit('budget.updated', { weddingId: parsed.data.weddingId })
    await refresh(parsed.data.weddingId)
    return ok({ deleted: true })
  })

export const createItemAction = async (raw: unknown): Promise<ActionResult<{ id: string }>> =>
  withAction('budget.createItem', async () => {
    const parsed = budgetItemSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'budget.manage')
    if (!access.ok) return access.error
    const id = await createItem(parsed.data)
    if (!id) return notFound()
    await emit('budget.updated', { weddingId: parsed.data.weddingId })
    await refresh(parsed.data.weddingId)
    return ok({ id })
  })

const deleteItemSchema = z.object({ weddingId: z.uuid(), itemId: z.uuid() })
export const deleteItemAction = async (raw: unknown): Promise<ActionResult<{ deleted: true }>> =>
  withAction('budget.deleteItem', async () => {
    const parsed = deleteItemSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'budget.manage')
    if (!access.ok) return access.error
    const didDelete = await deleteItem(parsed.data.weddingId, parsed.data.itemId)
    if (!didDelete) return notFound()
    await emit('budget.updated', { weddingId: parsed.data.weddingId })
    await refresh(parsed.data.weddingId)
    return ok({ deleted: true })
  })
