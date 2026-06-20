import { z } from 'zod'

export const vendorCategorySchema = z.enum([
  'photography',
  'videography',
  'dj_band',
  'photo_booth',
  'sweet_corner',
  'candy_bar',
  'flowers',
  'decor',
  'hotel',
  'airbnb',
  'transportation',
  'fireworks',
  'cake',
  'planner',
  'makeup',
  'hair',
  'other',
])

export const vendorSchema = z.object({
  weddingId: z.uuid(),
  category: vendorCategorySchema,
  name: z.string().min(1).max(160),
  contactPerson: z.string().max(160).optional(),
  phone: z.string().max(40).optional(),
  email: z.string().max(160).optional(),
  website: z.string().max(300).optional(),
  contractValueMinor: z.coerce.number().int().min(0).default(0),
  notes: z.string().max(1000).optional(),
})
export type VendorInput = z.infer<typeof vendorSchema>

export const recordPaymentSchema = z.object({
  weddingId: z.uuid(),
  vendorId: z.uuid(),
  kind: z.enum(['advance', 'installment', 'final']).default('installment'),
  amountMinor: z.coerce.number().int().positive(),
  dueDate: z.string().optional(), // ISO date
  markPaid: z.boolean().default(false),
})
export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>
