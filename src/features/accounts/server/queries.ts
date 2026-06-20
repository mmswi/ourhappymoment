import 'server-only'
import { eq } from 'drizzle-orm'
import { users } from '@/features/accounts/schema/users'
import { listWeddingsForUser } from '@/features/weddings/server/queries'
import type { WeddingView } from '@/features/weddings/types'
import { db } from '@/lib/db/client'

export type CurrentUser = { id: string; name: string; email: string; locale: string }

export const getCurrentUser = async (userId: string): Promise<CurrentUser | null> => {
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email, locale: users.locale })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)
  return rows[0] ?? null
}

export const listMyWeddings = (userId: string): Promise<WeddingView[]> =>
  listWeddingsForUser(userId)

// Planner dashboard rail: weddings with a date, soonest upcoming first. Pure ordering is unit-tested.
export const orderUpcoming = (weddings: WeddingView[], now: Date): WeddingView[] =>
  weddings
    .filter((w) => w.eventDate !== null && new Date(w.eventDate).getTime() >= now.getTime())
    .sort((a, b) => new Date(a.eventDate ?? 0).getTime() - new Date(b.eventDate ?? 0).getTime())

export const getUpcomingEvents = async (userId: string): Promise<WeddingView[]> => {
  const weddings = await listWeddingsForUser(userId)
  return orderUpcoming(weddings, new Date())
}
