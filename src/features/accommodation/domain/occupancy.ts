// Pure occupancy math (22). Override-exclusion invariant: a per-guest override is counted in its
// own room, and the overridden guest's GROUP DEFAULT occupancy is reduced by one per override — so
// the same person is never counted twice.

export type AssignmentLike = {
  roomId: string | null
  accommodationId: string
  occupancy: number
  guestGroupId: string | null // set on a group-default assignment
  overrideGroupId: string | null // the overridden guest's group (set on a per-guest override)
}

export const isWithinCapacity = (
  currentOccupancy: number,
  capacity: number,
  adding: number,
): boolean => currentOccupancy + adding <= capacity

const overrideCountsByGroup = (assignments: AssignmentLike[]): Map<string, number> => {
  const counts = new Map<string, number>()
  for (const a of assignments) {
    if (a.overrideGroupId) counts.set(a.overrideGroupId, (counts.get(a.overrideGroupId) ?? 0) + 1)
  }
  return counts
}

// Effective occupancy of one assignment: a group default is reduced by its group's override count.
const effectiveOccupancy = (a: AssignmentLike, overrides: Map<string, number>): number => {
  if (a.guestGroupId) return Math.max(0, a.occupancy - (overrides.get(a.guestGroupId) ?? 0))
  return a.occupancy // per-guest override counts fully in its own room
}

export const roomOccupancy = (roomId: string, assignments: AssignmentLike[]): number => {
  const overrides = overrideCountsByGroup(assignments)
  return assignments
    .filter((a) => a.roomId === roomId)
    .reduce((sum, a) => sum + effectiveOccupancy(a, overrides), 0)
}

export const propertyOccupancy = (
  accommodationId: string,
  assignments: AssignmentLike[],
): number => {
  const overrides = overrideCountsByGroup(assignments)
  return assignments
    .filter((a) => a.accommodationId === accommodationId)
    .reduce((sum, a) => sum + effectiveOccupancy(a, overrides), 0)
}
