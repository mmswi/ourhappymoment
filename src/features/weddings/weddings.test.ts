import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { and, eq } from 'drizzle-orm'
import { users } from '@/features/accounts/schema/users'
import { weddingMembers } from '@/features/weddings/schema/wedding-members'
import { weddings } from '@/features/weddings/schema/weddings'
import { createWedding } from '@/features/weddings/server/mutations'
import {
  getWeddingForPrincipal,
  listWeddingsForUser,
  resolveWeddingBySlug,
} from '@/features/weddings/server/queries'
import type { Principal } from '@/lib/auth/rbac'
import { db } from '@/lib/db/client'
import { runMigrations } from '@/lib/db/migrate'

const suffix = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`
let ownerId: string
let outsiderId: string
let weddingId: string
let weddingSlug: string

beforeAll(async () => {
  await runMigrations()
  const owner = await db
    .insert(users)
    .values({ email: `owner-${suffix}@example.test`, passwordHash: 'x', name: 'Owner' })
    .returning({ id: users.id })
  ownerId = owner[0]?.id ?? ''
  const outsider = await db
    .insert(users)
    .values({ email: `outsider-${suffix}@example.test`, passwordHash: 'x', name: 'Out' })
    .returning({ id: users.id })
  outsiderId = outsider[0]?.id ?? ''

  const wedding = await createWedding({
    createdBy: ownerId,
    coupleNames: `Mihai & Andreea ${suffix}`,
    defaultLocale: 'ro',
    role: 'newlywed',
  })
  weddingId = wedding.id
  weddingSlug = wedding.slug
})

afterAll(async () => {
  await db.delete(weddings).where(eq(weddings.id, weddingId))
  await db.delete(users).where(eq(users.id, ownerId))
  await db.delete(users).where(eq(users.id, outsiderId))
})

describe('createWedding', () => {
  it('atomically creates the wedding AND the creator membership row', async () => {
    const members = await db
      .select()
      .from(weddingMembers)
      .where(and(eq(weddingMembers.weddingId, weddingId), eq(weddingMembers.userId, ownerId)))
    expect(members).toHaveLength(1)
    expect(members[0]?.role).toBe('newlywed')
  })

  it('appears in listWeddingsForUser for the owner only', async () => {
    const ownerWeddings = await listWeddingsForUser(ownerId)
    expect(ownerWeddings.some((w) => w.id === weddingId)).toBe(true)
    const outsiderWeddings = await listWeddingsForUser(outsiderId)
    expect(outsiderWeddings.some((w) => w.id === weddingId)).toBe(false)
  })
})

describe('resolveWeddingBySlug (public)', () => {
  it('returns null for a draft wedding and the wedding once published', async () => {
    expect(await resolveWeddingBySlug(weddingSlug)).toBeNull() // default status = draft
    await db.update(weddings).set({ status: 'published' }).where(eq(weddings.id, weddingId))
    const published = await resolveWeddingBySlug(weddingSlug)
    expect(published?.id).toBe(weddingId)
    await db.update(weddings).set({ status: 'draft' }).where(eq(weddings.id, weddingId))
  })
})

describe('getWeddingForPrincipal (authorized loader)', () => {
  it('returns the wedding to a member and denies a non-member', async () => {
    const member: Principal = { type: 'user', userId: ownerId }
    const memberResult = await getWeddingForPrincipal({ principal: member, weddingId })
    expect(memberResult.ok).toBe(true)

    const outsider: Principal = { type: 'user', userId: outsiderId }
    const outsiderResult = await getWeddingForPrincipal({ principal: outsider, weddingId })
    expect(outsiderResult.ok).toBe(false)
  })
})
