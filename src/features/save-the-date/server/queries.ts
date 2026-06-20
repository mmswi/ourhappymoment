import 'server-only'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { guestGroups } from '@/features/guests/schema/guest-groups'
import { resolvePublicAccess } from '@/features/website/domain/access'
import { weddings } from '@/features/weddings/schema/weddings'
import { db } from '@/lib/db/client'
import { getOrSet } from '@/lib/redis/cache'
import { cacheKey } from '@/lib/redis/keys'

const landingSchema = z.discriminatedUnion('found', [
  z.object({ found: z.literal(false) }),
  z.object({
    found: z.literal(true),
    weddingId: z.string(),
    coupleNames: z.string(),
    slug: z.string(),
    eventDate: z.string().nullable(),
    isPublished: z.boolean(),
  }),
])
export type SaveTheDateLanding = z.infer<typeof landingSchema>

const composeLanding = async (slug: string): Promise<SaveTheDateLanding> => {
  const [wedding] = await db
    .select({
      id: weddings.id,
      coupleNames: weddings.coupleNames,
      eventDate: weddings.eventDate,
      status: weddings.status,
      visibility: weddings.visibility,
    })
    .from(weddings)
    .where(eq(weddings.slug, slug))
    .limit(1)
  if (!wedding) return { found: false }
  const access = resolvePublicAccess(wedding)
  return {
    found: true,
    weddingId: wedding.id,
    coupleNames: wedding.coupleNames,
    slug,
    eventDate: wedding.eventDate ? wedding.eventDate.toISOString() : null,
    isPublished: access.canRender,
  }
}

// Cached landing data (no PII). Code-gating for unpublished is applied by the page (checks the code
// against guest_groups), not cached.
export const getSaveTheDateLanding = (slug: string): Promise<SaveTheDateLanding> =>
  getOrSet({
    key: cacheKey.saveTheDate(slug),
    ttlSeconds: 3600,
    schema: landingSchema,
    load: () => composeLanding(slug),
  })

// Pre-publish gate: a valid invitation_code for this wedding grants teaser access.
export const isValidInvitationCode = async (weddingId: string, code: string): Promise<boolean> => {
  if (!code) return false
  const rows = await db
    .select({ id: guestGroups.id })
    .from(guestGroups)
    .where(and(eq(guestGroups.weddingId, weddingId), eq(guestGroups.invitationCode, code)))
    .limit(1)
  return rows.length > 0
}
