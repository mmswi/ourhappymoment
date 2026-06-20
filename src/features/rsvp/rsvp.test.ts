import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { eq } from 'drizzle-orm'
import { users } from '@/features/accounts/schema/users'
import { guestGroups } from '@/features/guests/schema/guest-groups'
import { guests } from '@/features/guests/schema/guests'
import { recordRsvp } from '@/features/rsvp/server/mutations'
import { loadTallyData } from '@/features/rsvp/server/queries'
import { submitRsvpSchema } from '@/features/rsvp/validation'
import { weddings } from '@/features/weddings/schema/weddings'
import { createWedding } from '@/features/weddings/server/mutations'
import { db } from '@/lib/db/client'
import { runMigrations } from '@/lib/db/migrate'

const suffix = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`
let userId: string
let weddingId: string
let groupId: string
let adultId: string
let childId: string

beforeAll(async () => {
  await runMigrations()
  const u = await db
    .insert(users)
    .values({ email: `rsvp-${suffix}@x.test`, passwordHash: 'x', name: 'R' })
    .returning({ id: users.id })
  userId = u[0]?.id ?? ''
  const wedding = await createWedding({
    createdBy: userId,
    coupleNames: `R & R ${suffix}`,
    defaultLocale: 'ro',
    role: 'newlywed',
  })
  weddingId = wedding.id
  const group = await db
    .insert(guestGroups)
    .values({ weddingId, label: 'Fam', invitationCode: `r-${suffix}` })
    .returning({ id: guestGroups.id })
  groupId = group[0]?.id ?? ''
  const a = await db
    .insert(guests)
    .values({ weddingId, guestGroupId: groupId, firstName: 'Ana', lastName: 'A', ageBand: 'adult' })
    .returning({ id: guests.id })
  adultId = a[0]?.id ?? ''
  const c = await db
    .insert(guests)
    .values({
      weddingId,
      guestGroupId: groupId,
      firstName: 'Cris',
      lastName: 'A',
      ageBand: 'child',
    })
    .returning({ id: guests.id })
  childId = c[0]?.id ?? ''
})

afterAll(async () => {
  await db.delete(weddings).where(eq(weddings.id, weddingId))
  await db.delete(users).where(eq(users.id, userId))
})

describe('submitRsvpSchema cross-field', () => {
  it('rejects accept with no attending guest, accepts with one, allows decline', () => {
    expect(submitRsvpSchema.safeParse({ decision: 'accept', guests: [] }).success).toBe(false)
    expect(
      submitRsvpSchema.safeParse({
        decision: 'accept',
        guests: [{ guestId: adultId, isAttending: true, ageBand: 'adult', menuId: null }],
      }).success,
    ).toBe(true)
    expect(submitRsvpSchema.safeParse({ decision: 'decline' }).success).toBe(true)
  })
})

describe('recordRsvp → tally', () => {
  it('accept records confirmed + per-person attendance and feeds the tally', async () => {
    const result = await recordRsvp({
      weddingId,
      guestGroupId: groupId,
      decision: 'accept',
      needsAccommodation: true,
      needsTransport: false,
      guests: [
        { guestId: adultId, isAttending: true, ageBand: 'adult', menuId: null },
        { guestId: childId, isAttending: false, ageBand: 'child', menuId: null },
      ],
    })
    expect(result.status).toBe('confirmed')
    expect(result.isFirstResponse).toBe(true)

    const tally = await loadTallyData(weddingId)
    expect(tally.confirmedGroups).toBe(1)
    expect(tally.attendingGuests).toBe(1)
    expect(tally.adultCount).toBe(1)
    expect(tally.accommodationRequests).toBe(1)
  })

  it('decline marks every member not attending', async () => {
    const result = await recordRsvp({
      weddingId,
      guestGroupId: groupId,
      decision: 'decline',
      needsAccommodation: false,
      needsTransport: false,
    })
    expect(result.status).toBe('declined')
    expect(result.isFirstResponse).toBe(false) // already responded above

    const tally = await loadTallyData(weddingId)
    expect(tally.declinedGroups).toBe(1)
    expect(tally.attendingGuests).toBe(0)
  })
})
