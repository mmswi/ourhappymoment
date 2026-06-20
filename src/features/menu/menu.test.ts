import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { eq } from 'drizzle-orm'
import { users } from '@/features/accounts/schema/users'
import { guestGroups } from '@/features/guests/schema/guest-groups'
import { guests } from '@/features/guests/schema/guests'
import { createMenu, menuIdsForWedding } from '@/features/menu/server/mutations'
import { getMenuSummary } from '@/features/menu/server/queries'
import { recordRsvp } from '@/features/rsvp/server/mutations'
import { weddings } from '@/features/weddings/schema/weddings'
import { createWedding } from '@/features/weddings/server/mutations'
import { db } from '@/lib/db/client'
import { runMigrations } from '@/lib/db/migrate'

const suffix = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`
let userId: string
let weddingId: string
let otherWeddingId: string
let groupId: string
let guestId: string
let menuId: string
let foreignMenuId: string

beforeAll(async () => {
  await runMigrations()
  const u = await db
    .insert(users)
    .values({ email: `menu-${suffix}@x.test`, passwordHash: 'x', name: 'M' })
    .returning({ id: users.id })
  userId = u[0]?.id ?? ''
  const w = await createWedding({
    createdBy: userId,
    coupleNames: `M ${suffix}`,
    defaultLocale: 'ro',
    role: 'newlywed',
  })
  weddingId = w.id
  const w2 = await createWedding({
    createdBy: userId,
    coupleNames: `O ${suffix}`,
    defaultLocale: 'ro',
    role: 'newlywed',
  })
  otherWeddingId = w2.id

  const menu = await createMenu({
    weddingId,
    name: 'Vegetarian',
    kind: 'vegetarian',
    isActive: true,
  })
  menuId = menu.id
  const foreign = await createMenu({
    weddingId: otherWeddingId,
    name: 'Foreign',
    kind: 'standard',
    isActive: true,
  })
  foreignMenuId = foreign.id

  const g = await db
    .insert(guestGroups)
    .values({ weddingId, label: 'Fam', invitationCode: `m-${suffix}` })
    .returning({ id: guestGroups.id })
  groupId = g[0]?.id ?? ''
  const guest = await db
    .insert(guests)
    .values({ weddingId, guestGroupId: groupId, firstName: 'Ana', lastName: 'M', ageBand: 'adult' })
    .returning({ id: guests.id })
  guestId = guest[0]?.id ?? ''
})

afterAll(async () => {
  await db.delete(weddings).where(eq(weddings.id, weddingId))
  await db.delete(weddings).where(eq(weddings.id, otherWeddingId))
  await db.delete(users).where(eq(users.id, userId))
})

describe('menu tenancy in recordRsvp', () => {
  it('accepts a menuId from this wedding', async () => {
    await recordRsvp({
      weddingId,
      guestGroupId: groupId,
      decision: 'accept',
      needsAccommodation: false,
      needsTransport: false,
      guests: [{ guestId, isAttending: true, ageBand: 'adult', menuId }],
    })
    const [row] = await db
      .select({ menuId: guests.menuId })
      .from(guests)
      .where(eq(guests.id, guestId))
    expect(row?.menuId).toBe(menuId)
  })

  it('DROPS a menuId from another wedding (tenancy guard)', async () => {
    await recordRsvp({
      weddingId,
      guestGroupId: groupId,
      decision: 'accept',
      needsAccommodation: false,
      needsTransport: false,
      guests: [{ guestId, isAttending: true, ageBand: 'adult', menuId: foreignMenuId }],
    })
    const [row] = await db
      .select({ menuId: guests.menuId })
      .from(guests)
      .where(eq(guests.id, guestId))
    expect(row?.menuId).toBeNull()
  })
})

describe('menu summary', () => {
  it('counts attending guests by menu', async () => {
    await recordRsvp({
      weddingId,
      guestGroupId: groupId,
      decision: 'accept',
      needsAccommodation: false,
      needsTransport: false,
      guests: [{ guestId, isAttending: true, ageBand: 'adult', menuId }],
    })
    const summary = await getMenuSummary(weddingId)
    const line = summary.lines.find((l) => l.menuId === menuId)
    expect(line?.count).toBe(1)
    expect(summary.totalAttending).toBe(1)
  })

  it('menuIdsForWedding scopes to the wedding', async () => {
    const ids = await menuIdsForWedding(weddingId)
    expect(ids.has(menuId)).toBe(true)
    expect(ids.has(foreignMenuId)).toBe(false)
  })
})
