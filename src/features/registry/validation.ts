import { z } from 'zod'

export const registryItemSchema = z.object({
  weddingId: z.uuid(),
  kind: z.enum(['cash', 'gift', 'honeymoon_fund']),
  title: z.string().min(1).max(160),
  description: z.string().max(1000).optional(),
  targetMinor: z.coerce.number().int().positive().optional(),
  url: z.string().max(500).optional(),
})
export type RegistryItemInput = z.infer<typeof registryItemSchema>

export const recordContributionSchema = z.object({
  registryItemId: z.uuid(),
  amountMinor: z.coerce.number().int().positive(),
  message: z.string().max(500).optional(),
})
export type RecordContributionInput = z.infer<typeof recordContributionSchema>
