import 'server-only'
import { and, asc, eq, isNotNull, ne } from 'drizzle-orm'
import { z } from 'zod'
import { guests } from '@/features/guests/schema/guests'
import { menus } from '@/features/menu/schema/menus'
import { UNASSIGNED_MENU } from '@/features/rsvp/domain/tally'
import { loadTallyData } from '@/features/rsvp/server/queries'
import { db } from '@/lib/db/client'
import { getOrSet } from '@/lib/redis/cache'
import { cacheKey } from '@/lib/redis/keys'

export type MenuRow = typeof menus.$inferSelect

export const listMenus = async (weddingId: string, activeOnly = false): Promise<MenuRow[]> => {
  const condition = activeOnly
    ? and(eq(menus.weddingId, weddingId), eq(menus.isActive, true))
    : eq(menus.weddingId, weddingId)
  return db.select().from(menus).where(condition).orderBy(asc(menus.sortOrder))
}

export type MenuSummaryLine = { menuId: string; name: string; kind: string; count: number }
export type MenuSummary = { lines: MenuSummaryLine[]; unassigned: number; totalAttending: number }

const menuSummarySchema = z.object({
  lines: z.array(
    z.object({ menuId: z.string(), name: z.string(), kind: z.string(), count: z.number() }),
  ),
  unassigned: z.number(),
  totalAttending: z.number(),
})

const computeMenuSummary = async (weddingId: string): Promise<MenuSummary> => {
  const [allMenus, tally] = await Promise.all([listMenus(weddingId), loadTallyData(weddingId)])
  const lines: MenuSummaryLine[] = allMenus.map((menu) => ({
    menuId: menu.id,
    name: menu.name,
    kind: menu.kind,
    count: tally.mealCounts[menu.id] ?? 0,
  }))
  return {
    lines,
    unassigned: tally.mealCounts[UNASSIGNED_MENU] ?? 0,
    totalAttending: tally.attendingGuests,
  }
}

// Read-through cache:menu-summary (TTL minutes; invalidated on rsvp/guest/menu writes via 04).
export const getMenuSummary = (weddingId: string): Promise<MenuSummary> =>
  getOrSet({
    key: cacheKey.menuSummary(weddingId),
    ttlSeconds: 120,
    schema: menuSummarySchema,
    load: () => computeMenuSummary(weddingId),
  })

export type DietaryNote = { name: string; dietary: string }

export const listDietaryNotes = async (weddingId: string): Promise<DietaryNote[]> => {
  const rows = await db
    .select({ firstName: guests.firstName, lastName: guests.lastName, dietary: guests.dietary })
    .from(guests)
    .where(
      and(
        eq(guests.weddingId, weddingId),
        eq(guests.isAttending, true),
        isNotNull(guests.dietary),
        ne(guests.dietary, ''),
      ),
    )
  return rows.map((r) => ({ name: `${r.firstName} ${r.lastName}`, dietary: r.dietary ?? '' }))
}
