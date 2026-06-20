import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { eq } from 'drizzle-orm'
import { users } from '@/features/accounts/schema/users'
import { organizations } from '@/features/crm/schema/organizations'
import { createOrganization, linkWeddingToOrganization } from '@/features/crm/server/mutations'
import { weddings } from '@/features/weddings/schema/weddings'
import { createWedding } from '@/features/weddings/server/mutations'
import { authorize } from '@/lib/auth/rbac'
import { db } from '@/lib/db/client'
import { runMigrations } from '@/lib/db/migrate'

// The 32 crux: an org member manages a wedding LINKED to their org (no wedding_members row), but
// NOT an unlinked wedding, and revenue math is correct. This is the headline security guarantee.
const suffix = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`
let plannerId: string
let outsiderId: string
let orgId: string
let linkedWeddingId: string
let unlinkedWeddingId: string

beforeAll(async () => {
  await runMigrations()
  // The planner owns the org. The outsider is unrelated; they create the weddings (direct members),
  // then the planner links one into the org WITHOUT being a wedding member.
  const p = await db
    .insert(users)
    .values({ email: `crm-planner-${suffix}@x.test`, passwordHash: 'x', name: 'P' })
    .returning({ id: users.id })
  plannerId = p[0]?.id ?? ''
  const o = await db
    .insert(users)
    .values({ email: `crm-outsider-${suffix}@x.test`, passwordHash: 'x', name: 'O' })
    .returning({ id: users.id })
  outsiderId = o[0]?.id ?? ''

  orgId = await createOrganization(`Agency ${suffix}`, plannerId)

  const linked = await createWedding({
    createdBy: outsiderId,
    coupleNames: `Linked ${suffix}`,
    defaultLocale: 'ro',
    role: 'newlywed',
  })
  linkedWeddingId = linked.id
  const unlinked = await createWedding({
    createdBy: outsiderId,
    coupleNames: `Unlinked ${suffix}`,
    defaultLocale: 'ro',
    role: 'newlywed',
  })
  unlinkedWeddingId = unlinked.id

  await linkWeddingToOrganization(orgId, linkedWeddingId)
})

afterAll(async () => {
  await db.delete(weddings).where(eq(weddings.id, linkedWeddingId))
  await db.delete(weddings).where(eq(weddings.id, unlinkedWeddingId))
  await db.delete(organizations).where(eq(organizations.id, orgId))
  await db.delete(users).where(eq(users.id, plannerId))
  await db.delete(users).where(eq(users.id, outsiderId))
})

describe('org↔wedding authorization composition', () => {
  const planner = () => ({ type: 'user' as const, userId: plannerId })

  it('org member manages a LINKED wedding without a direct membership row', async () => {
    const result = await authorize({
      principal: planner(),
      weddingId: linkedWeddingId,
      capability: 'wedding.edit',
    })
    expect(result.ok).toBe(true)
  })

  it('org member CANNOT reach an UNLINKED wedding', async () => {
    const result = await authorize({
      principal: planner(),
      weddingId: unlinkedWeddingId,
      capability: 'wedding.edit',
    })
    expect(result.ok).toBe(false)
  })

  it('a non-org user cannot reach the linked wedding via composition', async () => {
    const stranger = await db
      .insert(users)
      .values({ email: `crm-stranger-${suffix}@x.test`, passwordHash: 'x', name: 'S' })
      .returning({ id: users.id })
    const strangerId = stranger[0]?.id ?? ''
    const result = await authorize({
      principal: { type: 'user', userId: strangerId },
      weddingId: linkedWeddingId,
      capability: 'wedding.edit',
    })
    expect(result.ok).toBe(false)
    await db.delete(users).where(eq(users.id, strangerId))
  })
})
