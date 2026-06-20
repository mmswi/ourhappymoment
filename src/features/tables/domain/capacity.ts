// Pure seat-capacity rule (01 §7 / 20). count(table) must stay ≤ capacity. Server-validated;
// the client is never trusted.
export const hasCapacityFor = (seatedCount: number, capacity: number, adding = 1): boolean =>
  seatedCount + adding <= capacity

export const groupFitsTable = (seatedCount: number, capacity: number, groupSize: number): boolean =>
  seatedCount + groupSize <= capacity
