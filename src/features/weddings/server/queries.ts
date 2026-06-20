import 'server-only'
import { and, eq } from 'drizzle-orm'
import { weddingMembers } from '@/features/weddings/schema/wedding-members'
import { weddings } from '@/features/weddings/schema/weddings'
import { toWeddingView, type WeddingView } from '@/features/weddings/types'
import { authorize, type Capability, type Principal } from '@/lib/auth/rbac'
import { db } from '@/lib/db/client'
import { type ActionResult, unauthorized } from '@/lib/observability/result'

// Authorized loader for management pages: returns the wedding ONLY if the principal is authorized.
// Keep this separate from resolveWeddingBySlug (public) — conflating them leaks management access.
type GetWeddingInput = {
  principal: Principal
  weddingId: string
  capability?: Capability
}

export const getWeddingForPrincipal = async ({
  principal,
  weddingId,
  capability = 'wedding.view',
}: GetWeddingInput): Promise<ActionResult<WeddingView>> => {
  const access = await authorize({ principal, weddingId, capability })
  if (!access.ok) return access.error

  const rows = await db.select().from(weddings).where(eq(weddings.id, weddingId)).limit(1)
  const wedding = rows[0]
  // "not found" and "not authorized" are indistinguishable to avoid leaking existence (13 §5).
  if (!wedding) return unauthorized()
  return { ok: true, data: toWeddingView(wedding) }
}

// The planner/newlywed dashboard list — joined via membership, never the slug.
export const listWeddingsForUser = async (userId: string): Promise<WeddingView[]> => {
  const rows = await db
    .select()
    .from(weddings)
    .innerJoin(weddingMembers, eq(weddingMembers.weddingId, weddings.id))
    .where(eq(weddingMembers.userId, userId))
  return rows.map((row) => toWeddingView(row.weddings))
}

// Slug lookup by id (used by the magic-link entry to redirect to the public RSVP route).
export const getWeddingSlugById = async (weddingId: string): Promise<string | null> => {
  const rows = await db
    .select({ slug: weddings.slug })
    .from(weddings)
    .where(eq(weddings.id, weddingId))
    .limit(1)
  return rows[0]?.slug ?? null
}

// Single operating currency per wedding (01 §6) — money features derive currency from here, never
// from user input.
export const getWeddingCurrency = async (weddingId: string): Promise<string | null> => {
  const rows = await db
    .select({ currency: weddings.currency })
    .from(weddings)
    .where(eq(weddings.id, weddingId))
    .limit(1)
  return rows[0]?.currency ?? null
}

export type WeddingBasics = { coupleNames: string; slug: string; defaultLocale: string }

// Basics for a guest-session-scoped page (no published gate; the caller already holds a guest
// session bound to this wedding, which is the access proof — 01 §1).
export const getWeddingBasicsById = async (weddingId: string): Promise<WeddingBasics | null> => {
  const rows = await db
    .select({
      coupleNames: weddings.coupleNames,
      slug: weddings.slug,
      defaultLocale: weddings.defaultLocale,
    })
    .from(weddings)
    .where(eq(weddings.id, weddingId))
    .limit(1)
  return rows[0] ?? null
}

// Public resolution for the guest site. Returns a PUBLISHED wedding or null. Grants NOTHING.
export const resolveWeddingBySlug = async (slug: string): Promise<WeddingView | null> => {
  const rows = await db
    .select()
    .from(weddings)
    .where(and(eq(weddings.slug, slug), eq(weddings.status, 'published')))
    .limit(1)
  const wedding = rows[0]
  return wedding ? toWeddingView(wedding) : null
}
