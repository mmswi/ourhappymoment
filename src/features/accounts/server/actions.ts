'use server'

import {
  changePassword,
  createUser,
  findUserByEmail,
  updateProfile,
} from '@/features/accounts/server/mutations'
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from '@/features/accounts/validation'
import { verifyPassword } from '@/lib/auth/password'
import { endUserSession, getPrincipal, startUserSession } from '@/lib/auth/session'
import { withAction } from '@/lib/observability/action-wrapper'
import {
  type ActionResult,
  conflict,
  invalid,
  ok,
  rateLimited,
  unauthorized,
} from '@/lib/observability/result'
import { rateLimit } from '@/lib/redis/rate-limit'

// A fixed argon2id hash to verify against when the email is unknown — equalizes timing so login
// doesn't leak which emails exist (user-enumeration defense).
const DUMMY_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$3o8mP1m0Qk2u0a5f6g7h8i9j0k1l2m3n4o5p6q7r8s9'

export const registerAction = async (raw: unknown): Promise<ActionResult<{ userId: string }>> =>
  withAction('account.register', async () => {
    const parsed = registerSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)

    const limit = await rateLimit({
      action: 'register',
      key: parsed.data.email,
      limit: 5,
      windowSeconds: 3600,
    })
    if (!limit.ok) return rateLimited(limit.retryAfterSeconds)

    const user = await createUser(parsed.data)
    if (!user) return conflict('errors.auth.emailTaken')

    await startUserSession(user.id)
    return ok({ userId: user.id })
  })

export const loginAction = async (raw: unknown): Promise<ActionResult<{ userId: string }>> =>
  withAction('account.login', async () => {
    const parsed = loginSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)

    const limit = await rateLimit({
      action: 'login',
      key: parsed.data.email,
      limit: 10,
      windowSeconds: 600,
    })
    if (!limit.ok) return rateLimited(limit.retryAfterSeconds)

    const user = await findUserByEmail(parsed.data.email)
    const isValid = await verifyPassword(user?.passwordHash ?? DUMMY_HASH, parsed.data.password)
    // Generic error — never reveal whether the email exists.
    if (!user || !isValid) return unauthorized('errors.auth.invalidCredentials')

    await startUserSession(user.id)
    return ok({ userId: user.id })
  })

export const logoutAction = async (): Promise<ActionResult<{ loggedOut: true }>> =>
  withAction('account.logout', async () => {
    await endUserSession()
    return ok({ loggedOut: true })
  })

export const updateProfileAction = async (raw: unknown): Promise<ActionResult<{ updated: true }>> =>
  withAction('account.updateProfile', async () => {
    const parsed = updateProfileSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const principal = await getPrincipal()
    if (principal.type !== 'user') return unauthorized()
    await updateProfile(principal.userId, parsed.data)
    return ok({ updated: true })
  })

export const changePasswordAction = async (
  raw: unknown,
): Promise<ActionResult<{ changed: true }>> =>
  withAction('account.changePassword', async () => {
    const parsed = changePasswordSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const principal = await getPrincipal()
    if (principal.type !== 'user') return unauthorized()
    const didChange = await changePassword(principal.userId, parsed.data)
    if (!didChange) return unauthorized('errors.auth.invalidCredentials')
    return ok({ changed: true })
  })
