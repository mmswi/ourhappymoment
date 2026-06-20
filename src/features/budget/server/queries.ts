import 'server-only'
import { asc, eq } from 'drizzle-orm'
import { type BudgetOverview, computeBudget } from '@/features/budget/domain/budget-math'
import { budgetCategories } from '@/features/budget/schema/budget-categories'
import { budgetItems } from '@/features/budget/schema/budget-items'
import { db } from '@/lib/db/client'

export type CategoryRow = typeof budgetCategories.$inferSelect
export type ItemRow = typeof budgetItems.$inferSelect

export type BudgetView = {
  overview: BudgetOverview
  itemsByCategory: Record<string, ItemRow[]>
}

export const getBudgetOverview = async (weddingId: string): Promise<BudgetView> => {
  const [categories, items] = await Promise.all([
    db
      .select()
      .from(budgetCategories)
      .where(eq(budgetCategories.weddingId, weddingId))
      .orderBy(asc(budgetCategories.sortOrder)),
    db.select().from(budgetItems).where(eq(budgetItems.weddingId, weddingId)),
  ])
  const itemsByCategory: Record<string, ItemRow[]> = {}
  for (const item of items) {
    const list = itemsByCategory[item.budgetCategoryId] ?? []
    list.push(item)
    itemsByCategory[item.budgetCategoryId] = list
  }
  const overview = computeBudget(
    categories.map((c) => ({
      id: c.id,
      name: c.name,
      plannedMinor: c.plannedMinor,
      items: (itemsByCategory[c.id] ?? []).map((i) => ({
        plannedMinor: i.plannedMinor,
        actualMinor: i.actualMinor,
      })),
    })),
  )
  return { overview, itemsByCategory }
}
