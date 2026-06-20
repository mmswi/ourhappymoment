import 'server-only'
import { and, eq, sql } from 'drizzle-orm'
import { guests } from '@/features/guests/schema/guests'
import { menus } from '@/features/menu/schema/menus'
import { db } from '@/lib/db/client'

export type MenuRow = typeof menus.$inferSelect

type CreateMenuInput = {
  weddingId: string
  name: string
  kind: 'standard' | 'vegetarian' | 'vegan' | 'child' | 'custom'
  description?: string
  isActive: boolean
}

export const createMenu = async (input: CreateMenuInput): Promise<MenuRow> => {
  const maxOrder = await db
    .select({ max: sql<number>`coalesce(max(${menus.sortOrder}), 0)::int` })
    .from(menus)
    .where(eq(menus.weddingId, input.weddingId))
  const rows = await db
    .insert(menus)
    .values({ ...input, sortOrder: (maxOrder[0]?.max ?? 0) + 1 })
    .returning()
  const row = rows[0]
  if (!row) throw new Error('createMenu: insert returned no row')
  return row
}

type UpdateMenuInput = CreateMenuInput & { menuId: string }

export const updateMenu = async ({
  weddingId,
  menuId,
  ...patch
}: UpdateMenuInput): Promise<boolean> => {
  const result = await db
    .update(menus)
    .set({ ...patch, updatedAt: new Date() })
    .where(and(eq(menus.id, menuId), eq(menus.weddingId, weddingId)))
    .returning({ id: menus.id })
  return result.length > 0
}

// Guarded delete: refuse if any guest still references this menu (avoid silent reassignment).
export const deleteMenu = async (
  weddingId: string,
  menuId: string,
): Promise<{ ok: true } | { ok: false; reason: 'referenced' | 'not_found' }> => {
  const referencing = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(guests)
    .where(and(eq(guests.weddingId, weddingId), eq(guests.menuId, menuId)))
  if ((referencing[0]?.count ?? 0) > 0) return { ok: false, reason: 'referenced' }
  const result = await db
    .delete(menus)
    .where(and(eq(menus.id, menuId), eq(menus.weddingId, weddingId)))
    .returning({ id: menus.id })
  return result.length > 0 ? { ok: true } : { ok: false, reason: 'not_found' }
}

// Tenancy guard used by recordRsvp (16) — a guest's chosen menuId must belong to THIS wedding.
export const menuIdsForWedding = async (weddingId: string): Promise<Set<string>> => {
  const rows = await db.select({ id: menus.id }).from(menus).where(eq(menus.weddingId, weddingId))
  return new Set(rows.map((r) => r.id))
}
