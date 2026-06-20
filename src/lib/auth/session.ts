import 'server-only'
import { cookies } from 'next/headers'
import type { Principal } from '@/lib/auth/rbac'
import { serverEnv } from '@/lib/env'
import {
  createGuestSession,
  createSession,
  destroyGuestSession,
  destroySession,
  type GuestSession,
  readGuestSession,
  readSession,
  touchSession,
} from '@/lib/redis/session'

const USER_COOKIE = 'ohm_session'
const GUEST_COOKIE = 'ohm_guest'

const cookieOptions = {
  httpOnly: true,
  secure: serverEnv.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
}

// ---- user (account) session lifecycle ----

export const startUserSession = async (userId: string): Promise<void> => {
  const sessionId = await createSession(userId)
  const store = await cookies()
  store.set(USER_COOKIE, sessionId, cookieOptions)
}

export const endUserSession = async (): Promise<void> => {
  const store = await cookies()
  const sessionId = store.get(USER_COOKIE)?.value
  if (sessionId) await destroySession(sessionId)
  store.delete(USER_COOKIE)
}

// ---- guest (magic-link) session lifecycle ----

type StartGuestSessionInput = {
  guestId: string
  guestGroupId: string
  weddingId: string
  scope: GuestSession['scope']
}

export const startGuestSession = async (input: StartGuestSessionInput): Promise<void> => {
  const sessionId = await createGuestSession(input)
  const store = await cookies()
  store.set(GUEST_COOKIE, sessionId, cookieOptions)
}

export const endGuestSession = async (): Promise<void> => {
  const store = await cookies()
  const sessionId = store.get(GUEST_COOKIE)?.value
  if (sessionId) await destroyGuestSession(sessionId)
  store.delete(GUEST_COOKIE)
}

// The single entry the app uses to know who is calling. Resolves user, then guest, else anonymous.
export const getPrincipal = async (): Promise<Principal> => {
  const store = await cookies()

  const userSessionId = store.get(USER_COOKIE)?.value
  if (userSessionId) {
    const session = await readSession(userSessionId)
    if (session) {
      await touchSession(userSessionId) // sliding TTL
      return { type: 'user', userId: session.userId }
    }
  }

  const guestSessionId = store.get(GUEST_COOKIE)?.value
  if (guestSessionId) {
    const guest = await readGuestSession(guestSessionId)
    if (guest) {
      return {
        type: 'guest',
        guestId: guest.guestId,
        guestGroupId: guest.guestGroupId,
        weddingId: guest.weddingId,
        scope: guest.scope,
      }
    }
  }

  return { type: 'anonymous' }
}
