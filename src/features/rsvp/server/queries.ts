import 'server-only'
import { and, asc, eq, sql } from 'drizzle-orm'
import { guestGroups } from '@/features/guests/schema/guest-groups'
import { guests } from '@/features/guests/schema/guests'
import { computeTally, type WeddingTally, weddingTallySchema } from '@/features/rsvp/domain/tally'
import { rsvps } from '@/features/rsvp/schema/rsvps'
import { db } from '@/lib/db/client'
import { getOrSet } from '@/lib/redis/cache'
import { cacheKey } from '@/lib/redis/keys'

// Load the minimal rows and run the shared tally (01 §5). Point-in-time facts from Postgres.
export const loadTallyData = async (weddingId: string): Promise<WeddingTally> => {
  const [groupCountRows, guestRows, rsvpRows] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(guestGroups)
      .where(eq(guestGroups.weddingId, weddingId)),
    db
      .select({ ageBand: guests.ageBand, isAttending: guests.isAttending, menuId: guests.menuId })
      .from(guests)
      .where(eq(guests.weddingId, weddingId)),
    db
      .select({ status: rsvps.status, needsAccommodation: rsvps.needsAccommodation })
      .from(rsvps)
      .where(eq(rsvps.weddingId, weddingId)),
  ])
  return computeTally({
    groupCount: groupCountRows[0]?.count ?? 0,
    guests: guestRows,
    rsvps: rsvpRows,
  })
}

// Cached stats for the dashboard (TTL minutes; invalidated on every rsvp.*/guest.* write).
export const getRsvpStats = (weddingId: string): Promise<WeddingTally> =>
  getOrSet({
    key: cacheKey.rsvpStats(weddingId),
    ttlSeconds: 120,
    schema: weddingTallySchema,
    load: () => loadTallyData(weddingId),
  })

export type GuestResponseState = {
  id: string
  firstName: string
  lastName: string
  ageBand: 'adult' | 'child'
  isAttending: boolean | null
  menuId: string | null
  dietary: string | null
}

export type RsvpForGroup = {
  status: 'pending' | 'confirmed' | 'declined'
  message: string | null
  needsAccommodation: boolean
  needsTransport: boolean
  guests: GuestResponseState[]
}

// The guest's current state to render their form (scoped to their own group).
export const getRsvpForGroup = async (
  weddingId: string,
  guestGroupId: string,
): Promise<RsvpForGroup> => {
  const [rsvpRow] = await db
    .select()
    .from(rsvps)
    .where(and(eq(rsvps.weddingId, weddingId), eq(rsvps.guestGroupId, guestGroupId)))
    .limit(1)
  const guestRows = await db
    .select()
    .from(guests)
    .where(and(eq(guests.weddingId, weddingId), eq(guests.guestGroupId, guestGroupId)))
    .orderBy(asc(guests.lastName))

  return {
    status: rsvpRow?.status ?? 'pending',
    message: rsvpRow?.message ?? null,
    needsAccommodation: rsvpRow?.needsAccommodation ?? false,
    needsTransport: rsvpRow?.needsTransport ?? false,
    guests: guestRows.map((g) => ({
      id: g.id,
      firstName: g.firstName,
      lastName: g.lastName,
      ageBand: g.ageBand,
      isAttending: g.isAttending,
      menuId: g.menuId,
      dietary: g.dietary,
    })),
  }
}

export type RsvpListRow = { groupId: string; label: string; status: string; attending: number }

// Couple dashboard list — group + status + attending count. TODO(16): filters + keyset pagination.
export const listRsvps = async (weddingId: string): Promise<RsvpListRow[]> => {
  const rows = await db
    .select({
      groupId: guestGroups.id,
      label: guestGroups.label,
      status: sql<string>`coalesce(${rsvps.status}, 'pending')`,
      attending: sql<number>`count(${guests.id}) filter (where ${guests.isAttending} = true)::int`,
    })
    .from(guestGroups)
    .leftJoin(rsvps, eq(rsvps.guestGroupId, guestGroups.id))
    .leftJoin(guests, eq(guests.guestGroupId, guestGroups.id))
    .where(eq(guestGroups.weddingId, weddingId))
    .groupBy(guestGroups.id, rsvps.status)
    .orderBy(asc(guestGroups.label))
  return rows
}
