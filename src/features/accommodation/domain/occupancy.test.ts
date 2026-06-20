import { describe, expect, it } from 'bun:test'
import {
  type AssignmentLike,
  isWithinCapacity,
  propertyOccupancy,
  roomOccupancy,
} from '@/features/accommodation/domain/occupancy'

describe('occupancy', () => {
  it('isWithinCapacity blocks over-capacity', () => {
    expect(isWithinCapacity(6, 8, 2)).toBe(true)
    expect(isWithinCapacity(6, 8, 3)).toBe(false)
  })

  it('a per-guest override is excluded from its group default (no double-count)', () => {
    const assignments: AssignmentLike[] = [
      // group of 4 in room A
      {
        roomId: 'A',
        accommodationId: 'H',
        occupancy: 4,
        guestGroupId: 'g1',
        overrideGroupId: null,
      },
      // one member overridden to room B
      {
        roomId: 'B',
        accommodationId: 'H',
        occupancy: 1,
        guestGroupId: null,
        overrideGroupId: 'g1',
      },
    ]
    expect(roomOccupancy('A', assignments)).toBe(3) // 4 − 1 override
    expect(roomOccupancy('B', assignments)).toBe(1)
    // Property total counts each person once: 3 + 1 = 4
    expect(propertyOccupancy('H', assignments)).toBe(4)
  })
})
