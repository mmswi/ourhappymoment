import 'server-only'
import { randomBytes } from 'node:crypto'
import type { Redis } from 'ioredis'
import { z } from 'zod'
import { redis } from '@/lib/redis/client'
import { guestSessionKey, sessionKey } from '@/lib/redis/keys'

// Opaque session ids (no data encoded in them). 32 random bytes, url-safe.
const newSessionId = (): string => randomBytes(32).toString('base64url')

const USER_SESSION_IDLE_SECONDS = 7 * 24 * 3600 // sliding idle TTL
const USER_SESSION_MAX_SECONDS = 30 * 24 * 3600 // absolute cap
const GUEST_SESSION_SECONDS = 30 * 24 * 3600 // event window

const userSessionSchema = z.object({
  userId: z.uuid(),
  createdAt: z.number().int(),
})
export type UserSession = z.infer<typeof userSessionSchema>

const guestSessionSchema = z.object({
  guestId: z.uuid(),
  guestGroupId: z.uuid(),
  weddingId: z.uuid(),
  scope: z.enum(['rsvp', 'gallery', 'info', 'all']),
  createdAt: z.number().int(),
})
export type GuestSession = z.infer<typeof guestSessionSchema>

// ---- user (account) sessions ----

export const createSession = async (userId: string, client: Redis = redis): Promise<string> => {
  const id = newSessionId()
  const payload: UserSession = { userId, createdAt: Date.now() }
  await client.set(sessionKey(id), JSON.stringify(payload), 'EX', USER_SESSION_IDLE_SECONDS)
  return id
}

export const readSession = async (
  id: string,
  client: Redis = redis,
): Promise<UserSession | null> => {
  const raw = await client.get(sessionKey(id))
  if (raw === null) return null
  const parsed = userSessionSchema.safeParse(safeJson(raw))
  if (!parsed.success) return null
  const isExpiredByCap = Date.now() - parsed.data.createdAt > USER_SESSION_MAX_SECONDS * 1000
  if (isExpiredByCap) {
    await destroySession(id, client)
    return null
  }
  return parsed.data
}

export const touchSession = async (id: string, client: Redis = redis): Promise<void> => {
  await client.expire(sessionKey(id), USER_SESSION_IDLE_SECONDS)
}

export const destroySession = async (id: string, client: Redis = redis): Promise<void> => {
  await client.del(sessionKey(id))
}

// ---- guest (magic-link) sessions ----

type CreateGuestSessionInput = {
  guestId: string
  guestGroupId: string
  weddingId: string
  scope: GuestSession['scope']
}

export const createGuestSession = async (
  { guestId, guestGroupId, weddingId, scope }: CreateGuestSessionInput,
  client: Redis = redis,
): Promise<string> => {
  const id = newSessionId()
  const payload: GuestSession = { guestId, guestGroupId, weddingId, scope, createdAt: Date.now() }
  await client.set(guestSessionKey(id), JSON.stringify(payload), 'EX', GUEST_SESSION_SECONDS)
  return id
}

export const readGuestSession = async (
  id: string,
  client: Redis = redis,
): Promise<GuestSession | null> => {
  const raw = await client.get(guestSessionKey(id))
  if (raw === null) return null
  const parsed = guestSessionSchema.safeParse(safeJson(raw))
  return parsed.success ? parsed.data : null
}

export const destroyGuestSession = async (id: string, client: Redis = redis): Promise<void> => {
  await client.del(guestSessionKey(id))
}

const safeJson = (raw: string): unknown => {
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}
