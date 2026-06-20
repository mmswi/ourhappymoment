// Highest-stakes money math (24). Integer minor units only — never floats. remaining = planned −
// actual; over-budget = remaining < 0. Rollups per category + grand total.

export type ItemLike = { plannedMinor: number; actualMinor: number }
export type CategoryLike = { id: string; name: string; plannedMinor: number; items: ItemLike[] }

export type CategoryRollup = {
  id: string
  name: string
  targetMinor: number // category planned cap
  plannedMinor: number // rolled-up item planned
  actualMinor: number
  remainingMinor: number // planned − actual (item rollup based)
  isOverBudget: boolean
}

export type BudgetOverview = {
  categories: CategoryRollup[]
  totalPlannedMinor: number
  totalActualMinor: number
  totalRemainingMinor: number
  isOverBudget: boolean
}

export const computeBudget = (categories: CategoryLike[]): BudgetOverview => {
  const rolled = categories.map((category): CategoryRollup => {
    const plannedMinor = category.items.reduce((s, i) => s + i.plannedMinor, 0)
    const actualMinor = category.items.reduce((s, i) => s + i.actualMinor, 0)
    const remainingMinor = plannedMinor - actualMinor
    return {
      id: category.id,
      name: category.name,
      targetMinor: category.plannedMinor,
      plannedMinor,
      actualMinor,
      remainingMinor,
      isOverBudget: remainingMinor < 0,
    }
  })
  const totalPlannedMinor = rolled.reduce((s, c) => s + c.plannedMinor, 0)
  const totalActualMinor = rolled.reduce((s, c) => s + c.actualMinor, 0)
  const totalRemainingMinor = totalPlannedMinor - totalActualMinor
  return {
    categories: rolled,
    totalPlannedMinor,
    totalActualMinor,
    totalRemainingMinor,
    isOverBudget: totalRemainingMinor < 0,
  }
}

export const DEFAULT_CATEGORY_KEYS = [
  'venue',
  'food',
  'music',
  'photography',
  'flowers',
  'accommodation',
  'other',
] as const
