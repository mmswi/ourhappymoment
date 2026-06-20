import { z } from 'zod'

const moneyMinorSchema = z.coerce.number().int().nonnegative()

export const createOrganizationSchema = z.object({ name: z.string().min(1).max(160) })

export const crmClientSchema = z.object({
  organizationId: z.uuid(),
  displayName: z.string().min(1).max(160),
  contactName: z.string().max(160).optional(),
  contactEmail: z.string().max(160).optional(),
  weddingId: z.uuid().optional(),
  status: z.enum(['lead', 'active', 'closed']).default('lead'),
  contractValueMinor: moneyMinorSchema.default(0),
})

export const crmTaskSchema = z.object({
  organizationId: z.uuid(),
  title: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
  dueDate: z.string().optional(), // ISO
  clientId: z.uuid().optional(),
  weddingId: z.uuid().optional(),
})

export const recordCollectedSchema = z.object({
  organizationId: z.uuid(),
  clientId: z.uuid(),
  amountMinor: z.coerce.number().int().positive(),
})

export const linkWeddingSchema = z.object({ organizationId: z.uuid(), weddingId: z.uuid() })

export const orgVendorSchema = z.object({
  organizationId: z.uuid(),
  category: z.string().min(1),
  name: z.string().min(1).max(160),
  defaultContractValueMinor: moneyMinorSchema.optional(),
})

export const copyVendorToWeddingSchema = z.object({
  organizationId: z.uuid(),
  orgVendorId: z.uuid(),
  weddingId: z.uuid(),
})
