import { z } from 'zod'

export const menuKindSchema = z.enum(['standard', 'vegetarian', 'vegan', 'child', 'custom'])

export const createMenuSchema = z.object({
  weddingId: z.uuid(),
  name: z.string().min(1).max(120),
  kind: menuKindSchema.default('standard'),
  description: z.string().max(500).optional(),
  isActive: z.boolean().default(true),
})
export type CreateMenuInput = z.infer<typeof createMenuSchema>

export const updateMenuSchema = createMenuSchema.extend({ menuId: z.uuid() })
export type UpdateMenuInput = z.infer<typeof updateMenuSchema>
