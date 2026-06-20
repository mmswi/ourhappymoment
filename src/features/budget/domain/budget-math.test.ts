import { describe, expect, it } from 'bun:test'
import { type CategoryLike, computeBudget } from '@/features/budget/domain/budget-math'

describe('computeBudget', () => {
  it('rolls up planned/actual/remaining per category and total (minor units)', () => {
    const categories: CategoryLike[] = [
      {
        id: 'c1',
        name: 'Venue',
        plannedMinor: 1_000_000,
        items: [
          { plannedMinor: 800_000, actualMinor: 500_000 }, // 12.50k... in bani
          { plannedMinor: 200_000, actualMinor: 0 },
        ],
      },
      {
        id: 'c2',
        name: 'Music',
        plannedMinor: 300_000,
        items: [{ plannedMinor: 300_000, actualMinor: 350_000 }], // over budget
      },
    ]
    const result = computeBudget(categories)
    expect(result.categories[0]).toMatchObject({
      plannedMinor: 1_000_000,
      actualMinor: 500_000,
      remainingMinor: 500_000,
      isOverBudget: false,
    })
    expect(result.categories[1]).toMatchObject({
      plannedMinor: 300_000,
      actualMinor: 350_000,
      remainingMinor: -50_000,
      isOverBudget: true,
    })
    expect(result.totalPlannedMinor).toBe(1_300_000)
    expect(result.totalActualMinor).toBe(850_000)
    expect(result.totalRemainingMinor).toBe(450_000)
    expect(result.isOverBudget).toBe(false)
  })

  it('an empty category rolls up to zero', () => {
    const result = computeBudget([{ id: 'c', name: 'X', plannedMinor: 0, items: [] }])
    expect(result.categories[0]?.remainingMinor).toBe(0)
    expect(result.totalRemainingMinor).toBe(0)
  })
})
