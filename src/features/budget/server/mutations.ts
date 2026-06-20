import 'server-only'
import { and, eq, sql } from 'drizzle-orm'
import { DEFAULT_CATEGORY_KEYS } from '@/features/budget/domain/budget-math'
import { budgetCategories } from '@/features/budget/schema/budget-categories'
import { budgetItems } from '@/features/budget/schema/budget-items'
import type { BudgetCategoryInput, BudgetItemInput } from '@/features/budget/validation'
import { vendorPayments } from '@/features/vendors/schema/vendor-payments'
import { vendors } from '@/features/vendors/schema/vendors'
import { db } from '@/lib/db/client'

// Seed the seven default categories (idempotent — skips if any exist). Called on wedding.created.
export const seedDefaultBudgetCategories = async (
  weddingId: string,
  currency: string,
): Promise<void> => {
  const existing = await db
    .select({ id: budgetCategories.id })
    .from(budgetCategories)
    .where(eq(budgetCategories.weddingId, weddingId))
    .limit(1)
  if (existing.length > 0) return
  await db.insert(budgetCategories).values(
    DEFAULT_CATEGORY_KEYS.map((key, index) => ({
      weddingId,
      name: key, // localized at render via budget.category.<key>; stored as the key
      currency,
      sortOrder: index,
    })),
  )
}

export const createCategory = async (
  input: BudgetCategoryInput,
  currency: string,
): Promise<string> => {
  const max = await db
    .select({ m: sql<number>`coalesce(max(${budgetCategories.sortOrder}), -1)::int` })
    .from(budgetCategories)
    .where(eq(budgetCategories.weddingId, input.weddingId))
  const rows = await db
    .insert(budgetCategories)
    .values({ ...input, currency, sortOrder: (max[0]?.m ?? -1) + 1 })
    .returning({ id: budgetCategories.id })
  const id = rows[0]?.id
  if (!id) throw new Error('createCategory: insert returned no row')
  return id
}

export const deleteCategory = async (weddingId: string, categoryId: string): Promise<boolean> => {
  const result = await db
    .delete(budgetCategories)
    .where(and(eq(budgetCategories.id, categoryId), eq(budgetCategories.weddingId, weddingId)))
    .returning({ id: budgetCategories.id })
  return result.length > 0
}

// vendorId is validated to belong to this wedding; when set, actual is vendor-derived (ignore input).
export const createItem = async (input: BudgetItemInput): Promise<string | null> => {
  const [category] = await db
    .select({ id: budgetCategories.id })
    .from(budgetCategories)
    .where(
      and(
        eq(budgetCategories.id, input.budgetCategoryId),
        eq(budgetCategories.weddingId, input.weddingId),
      ),
    )
    .limit(1)
  if (!category) return null

  let actualMinor = input.actualMinor
  if (input.vendorId) {
    const [vendor] = await db
      .select({ id: vendors.id })
      .from(vendors)
      .where(and(eq(vendors.id, input.vendorId), eq(vendors.weddingId, input.weddingId)))
      .limit(1)
    if (!vendor) return null // vendor link cannot cross weddings
    actualMinor = await sumPaidForVendor(input.weddingId, input.vendorId)
  }

  const rows = await db
    .insert(budgetItems)
    .values({
      weddingId: input.weddingId,
      budgetCategoryId: input.budgetCategoryId,
      name: input.name,
      plannedMinor: input.plannedMinor,
      actualMinor,
      vendorId: input.vendorId ?? null,
      notes: input.notes ?? null,
    })
    .returning({ id: budgetItems.id })
  return rows[0]?.id ?? null
}

export const deleteItem = async (weddingId: string, itemId: string): Promise<boolean> => {
  const result = await db
    .delete(budgetItems)
    .where(and(eq(budgetItems.id, itemId), eq(budgetItems.weddingId, weddingId)))
    .returning({ id: budgetItems.id })
  return result.length > 0
}

const sumPaidForVendor = async (weddingId: string, vendorId: string): Promise<number> => {
  const rows = await db
    .select({ amount: vendorPayments.amountMinor, paidAt: vendorPayments.paidAt })
    .from(vendorPayments)
    .where(and(eq(vendorPayments.weddingId, weddingId), eq(vendorPayments.vendorId, vendorId)))
  return rows.filter((r) => r.paidAt !== null).reduce((s, r) => s + r.amount, 0)
}

// Recompute (not increment) actuals for all items linked to this vendor — idempotent / retry-safe.
export const setItemActualFromVendor = async (
  weddingId: string,
  vendorId: string,
): Promise<void> => {
  const paid = await sumPaidForVendor(weddingId, vendorId)
  await db
    .update(budgetItems)
    .set({ actualMinor: paid, updatedAt: new Date() })
    .where(and(eq(budgetItems.weddingId, weddingId), eq(budgetItems.vendorId, vendorId)))
}
