import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { users } from '@/features/accounts/schema/users'
import { weddings } from '@/features/weddings/schema/weddings'
import { addMember, createWedding } from '@/features/weddings/server/mutations'
import { ACCESS, authorize, type Capability, type Principal } from '@/lib/auth/rbac'
import { db } from '@/lib/db/client'
import { runMigrations } from '@/lib/db/migrate'

const suffix = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`
const capabilities = Object.keys(ACCESS) as Capability[]

const insertUser = async (tag: string): Promise<string> => {
  const rows = await db
    .insert(users)
    .values({ email: `${tag}-${suffix}@example.test`, passwordHash: 'x', name: tag })
    .returning({ id: users.id })
  const id = rows[0]?.id
  if (!id) throw new Error('failed to insert user')
  return id
}

let newlywedAId: string
let plannerAId: string
let outsiderId: string
let weddingAId: string
let weddingBId: string

beforeAll(async () => {
  await runMigrations()
  newlywedAId = await insertUser('newlywed')
  plannerAId = await insertUser('planner')
  outsiderId = await insertUser('outsider')

  const weddingA = await createWedding({
    createdBy: newlywedAId,
    coupleNames: `A & A ${suffix}`,
    defaultLocale: 'ro',
    role: 'newlywed',
  })
  weddingAId = weddingA.id
  await addMember({
    weddingId: weddingAId,
    userId: plannerAId,
    role: 'planner',
    invitedBy: newlywedAId,
  })

  const weddingB = await createWedding({
    createdBy: outsiderId,
    coupleNames: `B & B ${suffix}`,
    defaultLocale: 'ro',
    role: 'newlywed',
  })
  weddingBId = weddingB.id
})

afterAll(async () => {
  await db.delete(weddings).where(eq(weddings.id, weddingAId))
  await db.delete(weddings).where(eq(weddings.id, weddingBId))
  await db.delete(users).where(eq(users.id, newlywedAId))
  await db.delete(users).where(eq(users.id, plannerAId))
  await db.delete(users).where(eq(users.id, outsiderId))
})

const expectedForRole = (capability: Capability, role: 'newlywed' | 'planner'): boolean => {
  if (capability === 'wedding.create') return true // membership-free
  return ACCESS[capability][role]
}

describe('rbac matrix', () => {
  it('a newlywed member of A matches the matrix on A for every capability', async () => {
    const principal: Principal = { type: 'user', userId: newlywedAId }
    for (const capability of capabilities) {
      const result = await authorize({ principal, weddingId: weddingAId, capability })
      expect(result.ok).toBe(expectedForRole(capability, 'newlywed'))
    }
  })

  it('a planner member of A matches the matrix on A for every capability', async () => {
    const principal: Principal = { type: 'user', userId: plannerAId }
    for (const capability of capabilities) {
      const result = await authorize({ principal, weddingId: weddingAId, capability })
      expect(result.ok).toBe(expectedForRole(capability, 'planner'))
    }
  })

  it('CRITICAL: a member of A is denied membership-scoped capabilities on wedding B', async () => {
    const principal: Principal = { type: 'user', userId: plannerAId } // real planner, member of A only
    // planner *has* guest.manage in general — the only thing denying this is weddingId scoping.
    const onB = await authorize({ principal, weddingId: weddingBId, capability: 'guest.manage' })
    expect(onB.ok).toBe(false)
    // And it still works on A (sanity).
    const onA = await authorize({ principal, weddingId: weddingAId, capability: 'guest.manage' })
    expect(onA.ok).toBe(true)
  })

  it('a non-member is denied on a wedding they do not belong to', async () => {
    const principal: Principal = { type: 'user', userId: outsiderId } // member of B, not A
    const result = await authorize({ principal, weddingId: weddingAId, capability: 'guest.manage' })
    expect(result.ok).toBe(false)
  })

  it('anonymous is denied any membership-scoped capability', async () => {
    const principal: Principal = { type: 'anonymous' }
    const result = await authorize({ principal, weddingId: weddingAId, capability: 'rsvp.viewAll' })
    expect(result.ok).toBe(false)
  })

  it('a guest bound to A can act on its own scope on A but not on B', async () => {
    const guest: Principal = {
      type: 'guest',
      guestId: randomUUID(),
      guestGroupId: randomUUID(),
      weddingId: weddingAId,
      scope: 'all',
    }
    const ownOnA = await authorize({
      principal: guest,
      weddingId: weddingAId,
      capability: 'rsvp.submitOwn',
    })
    expect(ownOnA.ok).toBe(true)
    const ownOnB = await authorize({
      principal: guest,
      weddingId: weddingBId,
      capability: 'rsvp.submitOwn',
    })
    expect(ownOnB.ok).toBe(false)
    // A guest can never hold a management capability.
    const manageOnA = await authorize({
      principal: guest,
      weddingId: weddingAId,
      capability: 'guest.manage',
    })
    expect(manageOnA.ok).toBe(false)
  })
})
