import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { createHash, randomBytes } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { magicLinks } from '@/features/accounts/schema/magic-links'
import { users } from '@/features/accounts/schema/users'
import { guestGroups } from '@/features/guests/schema/guest-groups'
import { guests } from '@/features/guests/schema/guests'
import { weddings } from '@/features/weddings/schema/weddings'
import { createWedding } from '@/features/weddings/server/mutations'
import { findValidMagicLink } from '@/lib/auth/magic-link'
import { db } from '@/lib/db/client'
import { runMigrations } from '@/lib/db/migrate'

const suffix = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`
const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex')

let userId: string
let weddingId: string
let guestId: string
let guestGroupId: string

const insertLink = async (token: string, expiresAt: Date): Promise<void> => {
  await db.insert(magicLinks).values({
    weddingId,
    guestId,
    tokenHash: hashToken(token),
    purpose: 'all',
    expiresAt,
  })
}

beforeAll(async () => {
  await runMigrations()
  const owner = await db
    .insert(users)
    .values({ email: `ml-${suffix}@example.test`, passwordHash: 'x', name: 'ML' })
    .returning({ id: users.id })
  userId = owner[0]?.id ?? ''
  const wedding = await createWedding({
    createdBy: userId,
    coupleNames: `ML & ML ${suffix}`,
    defaultLocale: 'ro',
    role: 'newlywed',
  })
  weddingId = wedding.id
  const group = await db
    .insert(guestGroups)
    .values({ weddingId, label: 'Group', invitationCode: `ml-${suffix}` })
    .returning({ id: guestGroups.id })
  guestGroupId = group[0]?.id ?? ''
  const guest = await db
    .insert(guests)
    .values({ weddingId, guestGroupId, firstName: 'Ana', lastName: 'P', isPrimaryContact: true })
    .returning({ id: guests.id })
  guestId = guest[0]?.id ?? ''
})

afterAll(async () => {
  await db.delete(weddings).where(eq(weddings.id, weddingId))
  await db.delete(users).where(eq(users.id, userId))
})

describe('findValidMagicLink', () => {
  it('resolves a valid token to the guest household + scope', async () => {
    const token = randomBytes(32).toString('base64url')
    await insertLink(token, new Date(Date.now() + 60_000))
    const result = await findValidMagicLink(token)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.weddingId).toBe(weddingId)
      expect(result.guestId).toBe(guestId)
      expect(result.guestGroupId).toBe(guestGroupId)
      expect(result.scope).toBe('all')
    }
  })

  it('rejects an expired token', async () => {
    const token = randomBytes(32).toString('base64url')
    await insertLink(token, new Date(Date.now() - 1000))
    const result = await findValidMagicLink(token)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toBe('expired')
  })

  it('rejects an unknown token', async () => {
    const result = await findValidMagicLink(randomBytes(32).toString('base64url'))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toBe('invalid')
  })
})
