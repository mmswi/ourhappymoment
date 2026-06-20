import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { eq } from 'drizzle-orm'
import { users } from '@/features/accounts/schema/users'
import { guestGroups } from '@/features/guests/schema/guest-groups'
import { guests } from '@/features/guests/schema/guests'
import { groupFitsTable, hasCapacityFor } from '@/features/tables/domain/capacity'
import { assignSeat, createTable } from '@/features/tables/server/mutations'
import { weddings } from '@/features/weddings/schema/weddings'
import { createWedding } from '@/features/weddings/server/mutations'
import { db } from '@/lib/db/client'
import { runMigrations } from '@/lib/db/migrate'

describe('capacity rules (pure)', () => {
  it('blocks the (capacity+1)-th seat', () => {
    expect(hasCapacityFor(7, 8)).toBe(true)
    expect(hasCapacityFor(8, 8)).toBe(false)
    expect(groupFitsTable(6, 8, 2)).toBe(true)
    expect(groupFitsTable(6, 8, 3)).toBe(false)
  })
})

const suffix = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`
let userId: string
let weddingId: string
let groupId: string
let tableId: string

beforeAll(async () => {
  await runMigrations()
  const u = await db
    .insert(users)
    .values({ email: `tbl-${suffix}@x.test`, passwordHash: 'x', name: 'T' })
    .returning({ id: users.id })
  userId = u[0]?.id ?? ''
  const w = await createWedding({
    createdBy: userId,
    coupleNames: `T ${suffix}`,
    defaultLocale: 'ro',
    role: 'newlywed',
  })
  weddingId = w.id
  const g = await db
    .insert(guestGroups)
    .values({ weddingId, label: 'G', invitationCode: `t-${suffix}` })
    .returning({ id: guestGroups.id })
  groupId = g[0]?.id ?? ''
  const table = await createTable({
    weddingId,
    name: 'T1',
    shape: 'round',
    capacity: 1,
    kind: 'regular',
  })
  tableId = table.id
})

afterAll(async () => {
  await db.delete(weddings).where(eq(weddings.id, weddingId))
  await db.delete(users).where(eq(users.id, userId))
})

describe('assignSeat capacity enforcement', () => {
  it('seats up to capacity then blocks over-capacity', async () => {
    const make = async (name: string) => {
      const rows = await db
        .insert(guests)
        .values({ weddingId, guestGroupId: groupId, firstName: name, lastName: 'X' })
        .returning({ id: guests.id })
      return rows[0]?.id ?? ''
    }
    const a = await make('A')
    const b = await make('B')

    const first = await assignSeat(weddingId, a, tableId)
    expect(first.ok).toBe(true)

    const second = await assignSeat(weddingId, b, tableId) // capacity is 1 → blocked
    expect(second.ok).toBe(false)
    if (!second.ok) expect(second.reason).toBe('over_capacity')
  })

  it('rejects a table from another wedding context (not_found)', async () => {
    const rows = await db
      .insert(guests)
      .values({ weddingId, guestGroupId: groupId, firstName: 'C', lastName: 'X' })
      .returning({ id: guests.id })
    const result = await assignSeat(
      weddingId,
      rows[0]?.id ?? '',
      '00000000-0000-0000-0000-000000000000',
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toBe('not_found')
  })
})
