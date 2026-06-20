import { z } from 'zod'

const moneyMinorSchema = z.coerce.number().int().nonnegative()

export const budgetCategorySchema = z.object({
  weddingId: z.uuid(),
  name: z.string().min(1).max(120),
  plannedMinor: moneyMinorSchema.default(0),
})
export type BudgetCategoryInput = z.infer<typeof budgetCategorySchema>

export const budgetItemSchema = z.object({
  weddingId: z.uuid(),
  budgetCategoryId: z.uuid(),
  name: z.string().min(1).max(160),
  plannedMinor: moneyMinorSchema.default(0),
  actualMinor: moneyMinorSchema.default(0), // ignored server-side when vendorId is set
  vendorId: z.uuid().optional(),
  notes: z.string().max(500).optional(),
})
export type BudgetItemInput = z.infer<typeof budgetItemSchema>
