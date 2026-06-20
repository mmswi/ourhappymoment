import { describe, expect, it } from 'bun:test'
import { computeTally } from '@/features/rsvp/domain/tally'

describe('computeTally', () => {
  it('computes household + per-person metrics correctly', () => {
    const tally = computeTally({
      groupCount: 4,
      guests: [
        { ageBand: 'adult', isAttending: true, menuId: 'm1' },
        { ageBand: 'adult', isAttending: true, menuId: 'm2' },
        { ageBand: 'child', isAttending: true, menuId: null },
        { ageBand: 'adult', isAttending: false, menuId: null },
        { ageBand: 'adult', isAttending: null, menuId: null },
      ],
      rsvps: [
        { status: 'confirmed', needsAccommodation: true },
        { status: 'declined', needsAccommodation: false },
        { status: 'pending', needsAccommodation: false },
      ],
    })

    expect(tally.invitedGroups).toBe(4)
    expect(tally.invitedGuests).toBe(5)
    expect(tally.confirmedGroups).toBe(1)
    expect(tally.declinedGroups).toBe(1)
    // 4 groups, 1 confirmed + 1 declined → 2 pending (incl the group with no rsvp row).
    expect(tally.pendingGroups).toBe(2)
    expect(tally.attendingGuests).toBe(3)
    expect(tally.adultCount).toBe(2)
    expect(tally.childCount).toBe(1)
    expect(tally.attendeeCount).toBe(3)
    expect(tally.responseRate).toBeCloseTo(0.5)
    expect(tally.attendanceRate).toBeCloseTo(3 / 5)
    expect(tally.mealCounts).toEqual({ m1: 1, m2: 1, unassigned: 1 })
    expect(tally.accommodationRequests).toBe(1)
  })

  it('handles an empty wedding without dividing by zero', () => {
    const tally = computeTally({ groupCount: 0, guests: [], rsvps: [] })
    expect(tally.responseRate).toBe(0)
    expect(tally.attendanceRate).toBe(0)
    expect(tally.pendingGroups).toBe(0)
    expect(tally.mealCounts).toEqual({})
  })
})
