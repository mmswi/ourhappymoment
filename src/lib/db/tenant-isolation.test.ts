import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { and, eq } from 'drizzle-orm'
import { users } from '@/features/accounts/schema/users'
import { guestGroups } from '@/features/guests/schema/guest-groups'
import { guests } from '@/features/guests/schema/guests'
import { rsvps } from '@/features/rsvp/schema/rsvps'
import { weddings } from '@/features/weddings/schema/weddings'
import { db } from '@/lib/db/client'
import { runMigrations } from '@/lib/db/migrate'

// Integration test against the docker Postgres. Proves tenant isolation + the 01 §7 invariants.
const suffix = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`

const firstOrThrow = <T>(rows: T[]): T => {
  const row = rows[0]
  if (!row) throw new Error('expected at least one row')
  return row
}

let userId: string
let weddingAId: string
let weddingBId: string
let groupAId: string
let groupBId: string

beforeAll(async () => {
  await runMigrations()

  const user = firstOrThrow(
    await db
      .insert(users)
      .values({ email: `iso-${suffix}@example.test`, passwordHash: 'x', name: 'Test' })
      .returning(),
  )
  userId = user.id

  const weddingA = firstOrThrow(
    await db
      .insert(weddings)
      .values({ slug: `iso-a-${suffix}`, coupleNames: 'A & A', createdBy: userId })
      .returning(),
  )
  const weddingB = firstOrThrow(
    await db
      .insert(weddings)
      .values({ slug: `iso-b-${suffix}`, coupleNames: 'B & B', createdBy: userId })
      .returning(),
  )
  weddingAId = weddingA.id
  weddingBId = weddingB.id

  const groupA = firstOrThrow(
    await db
      .insert(guestGroups)
      .values({ weddingId: weddingAId, label: 'Group A', invitationCode: `ca-${suffix}` })
      .returning(),
  )
  const groupB = firstOrThrow(
    await db
      .insert(guestGroups)
      .values({ weddingId: weddingBId, label: 'Group B', invitationCode: `cb-${suffix}` })
      .returning(),
  )
  groupAId = groupA.id
  groupBId = groupB.id

  await db
    .insert(guests)
    .values({ weddingId: weddingAId, guestGroupId: groupAId, firstName: 'Ana', lastName: 'A' })
  await db
    .insert(guests)
    .values({ weddingId: weddingBId, guestGroupId: groupBId, firstName: 'Bob', lastName: 'B' })
})

afterAll(async () => {
  // weddings cascade to groups/guests/rsvps; createdBy has no cascade, so delete weddings then user.
  await db.delete(weddings).where(eq(weddings.id, weddingAId))
  await db.delete(weddings).where(eq(weddings.id, weddingBId))
  await db.delete(users).where(eq(users.id, userId))
})

describe('tenant isolation', () => {
  it('a weddingId-scoped query returns only that wedding rows', async () => {
    const aGuests = await db.select().from(guests).where(eq(guests.weddingId, weddingAId))
    expect(aGuests).toHaveLength(1)
    expect(aGuests[0]?.firstName).toBe('Ana')
    // No row from wedding B leaks into wedding A's scope.
    const leaked = aGuests.filter((g) => g.weddingId === weddingBId)
    expect(leaked).toHaveLength(0)
  })

  it('enforces exactly one rsvp per guest_group (unique index)', async () => {
    await db.insert(rsvps).values({ weddingId: weddingAId, guestGroupId: groupAId })
    let didReject = false
    try {
      await db.insert(rsvps).values({ weddingId: weddingAId, guestGroupId: groupAId })
    } catch {
      didReject = true
    }
    expect(didReject).toBe(true)
  })

  it('cascades guests + rsvps when a guest_group is deleted', async () => {
    const group = firstOrThrow(
      await db
        .insert(guestGroups)
        .values({ weddingId: weddingAId, label: 'Cascade', invitationCode: `cc-${suffix}` })
        .returning(),
    )
    await db
      .insert(guests)
      .values({ weddingId: weddingAId, guestGroupId: group.id, firstName: 'Cara', lastName: 'C' })
    await db.insert(rsvps).values({ weddingId: weddingAId, guestGroupId: group.id })

    await db.delete(guestGroups).where(eq(guestGroups.id, group.id))

    const remainingGuests = await db
      .select()
      .from(guests)
      .where(and(eq(guests.weddingId, weddingAId), eq(guests.guestGroupId, group.id)))
    const remainingRsvps = await db.select().from(rsvps).where(eq(rsvps.guestGroupId, group.id))
    expect(remainingGuests).toHaveLength(0)
    expect(remainingRsvps).toHaveLength(0)
  })
})
