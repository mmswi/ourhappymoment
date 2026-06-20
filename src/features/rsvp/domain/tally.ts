import { z } from 'zod'

// THE shared derived-metric definitions (01 §5). RSVP dashboard (16), analytics (29), menu
// summary (17), and prediction (31) MUST all use these — never re-invent counts per feature.
// Pure functions over minimal rows; queries load the rows, cache the result (00 §5).

export type GuestForTally = {
  ageBand: 'adult' | 'child'
  isAttending: boolean | null
  menuId: string | null
}

export type RsvpForTally = {
  status: 'pending' | 'confirmed' | 'declined'
  needsAccommodation: boolean
}

export type TallyInput = {
  groupCount: number
  guests: GuestForTally[]
  rsvps: RsvpForTally[]
}

export const UNASSIGNED_MENU = 'unassigned' as const

export type WeddingTally = {
  invitedGroups: number
  invitedGuests: number
  confirmedGroups: number
  declinedGroups: number
  pendingGroups: number
  attendingGuests: number
  adultCount: number
  childCount: number
  attendeeCount: number
  responseRate: number
  attendanceRate: number
  mealCounts: Record<string, number>
  accommodationRequests: number
}

// Schema to validate a cached tally on read (getOrSet poison-guard).
export const weddingTallySchema = z.object({
  invitedGroups: z.number(),
  invitedGuests: z.number(),
  confirmedGroups: z.number(),
  declinedGroups: z.number(),
  pendingGroups: z.number(),
  attendingGuests: z.number(),
  adultCount: z.number(),
  childCount: z.number(),
  attendeeCount: z.number(),
  responseRate: z.number(),
  attendanceRate: z.number(),
  mealCounts: z.record(z.string(), z.number()),
  accommodationRequests: z.number(),
})

export const computeTally = ({ groupCount, guests, rsvps }: TallyInput): WeddingTally => {
  const invitedGuests = guests.length
  const confirmedGroups = rsvps.filter((r) => r.status === 'confirmed').length
  const declinedGroups = rsvps.filter((r) => r.status === 'declined').length
  // Groups without an rsvp row count as pending too (01 §4).
  const pendingGroups = Math.max(0, groupCount - confirmedGroups - declinedGroups)

  const attending = guests.filter((g) => g.isAttending === true)
  const adultCount = attending.filter((g) => g.ageBand === 'adult').length
  const childCount = attending.filter((g) => g.ageBand === 'child').length
  const attendingGuests = attending.length

  const mealCounts: Record<string, number> = {}
  for (const guest of attending) {
    const key = guest.menuId ?? UNASSIGNED_MENU
    mealCounts[key] = (mealCounts[key] ?? 0) + 1
  }

  const responded = confirmedGroups + declinedGroups
  const responseRate = groupCount > 0 ? responded / groupCount : 0
  const attendanceRate = invitedGuests > 0 ? attendingGuests / invitedGuests : 0
  const accommodationRequests = rsvps.filter((r) => r.needsAccommodation).length

  return {
    invitedGroups: groupCount,
    invitedGuests,
    confirmedGroups,
    declinedGroups,
    pendingGroups,
    attendingGuests,
    adultCount,
    childCount,
    attendeeCount: adultCount + childCount,
    responseRate,
    attendanceRate,
    mealCounts,
    accommodationRequests,
  }
}
