import 'server-only'
import { eq } from 'drizzle-orm'
import { users } from '@/features/accounts/schema/users'
import { hashPassword, verifyPassword } from '@/lib/auth/password'
import type { ActiveLocale } from '@/i18n/config'
import { db } from '@/lib/db/client'

export type UserRow = typeof users.$inferSelect

type CreateUserInput = {
  name: string
  email: string
  password: string
  locale: ActiveLocale
}

export const findUserByEmail = async (email: string): Promise<UserRow | null> => {
  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1)
  return rows[0] ?? null
}

// Returns null if the email is already taken (caller maps to a conflict, no enumeration leak).
export const createUser = async ({
  name,
  email,
  password,
  locale,
}: CreateUserInput): Promise<UserRow | null> => {
  const existing = await findUserByEmail(email)
  if (existing) return null
  const passwordHash = await hashPassword(password)
  const rows = await db.insert(users).values({ name, email, passwordHash, locale }).returning()
  return rows[0] ?? null
}

export const updateProfile = async (
  userId: string,
  { name, locale }: { name: string; locale: ActiveLocale },
): Promise<void> => {
  await db.update(users).set({ name, locale, updatedAt: new Date() }).where(eq(users.id, userId))
}

// Returns false on wrong current password (never reveals which check failed).
export const changePassword = async (
  userId: string,
  { currentPassword, newPassword }: { currentPassword: string; newPassword: string },
): Promise<boolean> => {
  const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  const user = rows[0]
  if (!user) return false
  const isCurrentValid = await verifyPassword(user.passwordHash, currentPassword)
  if (!isCurrentValid) return false
  const passwordHash = await hashPassword(newPassword)
  await db.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, userId))
  return true
}
