import 'server-only'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { magicLinks } from '@/features/accounts/schema/magic-links'
import { guests } from '@/features/guests/schema/guests'
import { startGuestSession } from '@/lib/auth/session'
import { db } from '@/lib/db/client'
import { serverEnv } from '@/lib/env'
import { emit } from '@/lib/events/emit'
import { checkRateLimit } from '@/lib/redis/rate-limit'

// Magic-link semantics (07 §3): the token is high-entropy and stored ONLY as a hash. Establishing a
// guest session is rate-limited per verify, but the household may re-open the link until expires_at
// (so a couple re-sending one link works). used_at records the last verification for audit; it does
// NOT permanently consume the link. A verified link grants exactly one wedding's guest scope.

const MAGIC_LINK_TTL_SECONDS = 30 * 24 * 3600
type Purpose = 'rsvp' | 'gallery' | 'info' | 'all'

const generateToken = (): string => randomBytes(32).toString('base64url')
const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex')

const hashesMatch = (a: string, b: string): boolean => {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

type IssueInput = {
  weddingId: string
  guestId: string
  purpose: Purpose
  issuedTo?: string
}

type IssueResult =
  | { ok: true; url: string }
  | { ok: false; error: 'rate_limited'; retryAfterSeconds: number }

export const issueMagicLink = async ({
  weddingId,
  guestId,
  purpose,
  issuedTo,
}: IssueInput): Promise<IssueResult> => {
  const limit = await checkRateLimit('magicLinkIssue', weddingId)
  if (!limit.ok)
    return { ok: false, error: 'rate_limited', retryAfterSeconds: limit.retryAfterSeconds }

  const token = generateToken()
  const expiresAt = new Date(Date.now() + MAGIC_LINK_TTL_SECONDS * 1000)
  await db.insert(magicLinks).values({
    weddingId,
    guestId,
    tokenHash: hashToken(token),
    purpose,
    issuedTo,
    expiresAt,
  })

  await emit('magiclink.issued', { weddingId, guestId, purpose })
  return { ok: true, url: `${serverEnv.NEXT_PUBLIC_APP_URL}/i/${token}` }
}

type LinkLookup =
  | {
      ok: true
      linkId: string
      weddingId: string
      guestId: string
      guestGroupId: string
      scope: Purpose
    }
  | { ok: false; error: 'invalid' | 'expired' }

// Validate a token (hash match, not expired) and resolve the household. No rate limit, no session,
// no emit — pure lookup, so it's unit-testable without a Next request scope.
export const findValidMagicLink = async (token: string): Promise<LinkLookup> => {
  const tokenHash = hashToken(token)
  const rows = await db
    .select()
    .from(magicLinks)
    .where(eq(magicLinks.tokenHash, tokenHash))
    .limit(1)
  const link = rows[0]
  if (!link || !hashesMatch(link.tokenHash, tokenHash)) return { ok: false, error: 'invalid' }
  if (link.expiresAt.getTime() < Date.now()) return { ok: false, error: 'expired' }

  // magic_links carries guest_id only (00 §3) — resolve the household from the guests row.
  const guestRows = await db
    .select({ guestGroupId: guests.guestGroupId, weddingId: guests.weddingId })
    .from(guests)
    .where(and(eq(guests.id, link.guestId), eq(guests.weddingId, link.weddingId)))
    .limit(1)
  const guest = guestRows[0]
  if (!guest) return { ok: false, error: 'invalid' }

  return {
    ok: true,
    linkId: link.id,
    weddingId: link.weddingId,
    guestId: link.guestId,
    guestGroupId: guest.guestGroupId,
    scope: link.purpose as Purpose,
  }
}

type VerifyResult =
  | { ok: true; weddingId: string; guestId: string; guestGroupId: string; scope: Purpose }
  | { ok: false; error: 'rate_limited' | 'invalid' | 'expired'; retryAfterSeconds?: number }

export const verifyMagicLink = async (token: string, ip: string): Promise<VerifyResult> => {
  const limit = await checkRateLimit('magicLinkVerify', ip)
  if (!limit.ok)
    return { ok: false, error: 'rate_limited', retryAfterSeconds: limit.retryAfterSeconds }

  const lookup = await findValidMagicLink(token)
  if (!lookup.ok) return lookup

  // Establish the guest session (Next request scope) and record last use for audit (reusable until
  // expires_at). The household can re-open a forwarded link until then.
  await startGuestSession({
    guestId: lookup.guestId,
    guestGroupId: lookup.guestGroupId,
    weddingId: lookup.weddingId,
    scope: lookup.scope,
  })
  await db.update(magicLinks).set({ usedAt: new Date() }).where(eq(magicLinks.id, lookup.linkId))
  await emit('magiclink.verified', { weddingId: lookup.weddingId, guestId: lookup.guestId })

  return {
    ok: true,
    weddingId: lookup.weddingId,
    guestId: lookup.guestId,
    guestGroupId: lookup.guestGroupId,
    scope: lookup.scope,
  }
}
