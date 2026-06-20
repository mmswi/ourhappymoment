import 'server-only'
import { asc, eq, inArray, sql } from 'drizzle-orm'
import { guestGroups } from '@/features/guests/schema/guest-groups'
import { guests } from '@/features/guests/schema/guests'
import { db } from '@/lib/db/client'

export type GuestListRow = {
  id: string
  firstName: string
  lastName: string
  phone: string | null
  email: string | null
  ageBand: 'adult' | 'child'
  isPrimaryContact: boolean
  isAttending: boolean | null
}

export type GuestGroupWithGuests = {
  id: string
  label: string
  invitationCode: string
  invitedHeadcount: number | null
  guests: GuestListRow[]
}

// Household-grained list (guests live under their group). TODO(15): keyset pagination + status/menu
// filters for large weddings; this loads all groups for the wedding.
export const listGroupsWithGuests = async (weddingId: string): Promise<GuestGroupWithGuests[]> => {
  const groups = await db
    .select()
    .from(guestGroups)
    .where(eq(guestGroups.weddingId, weddingId))
    .orderBy(asc(guestGroups.label))

  if (groups.length === 0) return []

  const groupIds = groups.map((g) => g.id)
  const guestRows = await db
    .select()
    .from(guests)
    .where(inArray(guests.guestGroupId, groupIds))
    .orderBy(asc(guests.lastName), asc(guests.firstName))

  const guestsByGroup = new Map<string, GuestListRow[]>()
  for (const guest of guestRows) {
    const list = guestsByGroup.get(guest.guestGroupId) ?? []
    list.push({
      id: guest.id,
      firstName: guest.firstName,
      lastName: guest.lastName,
      phone: guest.phone,
      email: guest.email,
      ageBand: guest.ageBand,
      isPrimaryContact: guest.isPrimaryContact,
      isAttending: guest.isAttending,
    })
    guestsByGroup.set(guest.guestGroupId, list)
  }

  return groups.map((group) => ({
    id: group.id,
    label: group.label,
    invitationCode: group.invitationCode,
    invitedHeadcount: group.invitedHeadcount,
    guests: guestsByGroup.get(group.id) ?? [],
  }))
}

export const countGuests = async (weddingId: string): Promise<number> => {
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(guests)
    .where(eq(guests.weddingId, weddingId))
  return rows[0]?.count ?? 0
}
