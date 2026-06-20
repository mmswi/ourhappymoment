import 'server-only'
import { and, eq } from 'drizzle-orm'
import { vendorPayments } from '@/features/vendors/schema/vendor-payments'
import { vendors } from '@/features/vendors/schema/vendors'
import type { VendorInput } from '@/features/vendors/validation'
import { db } from '@/lib/db/client'

export type VendorRow = typeof vendors.$inferSelect

export const addVendor = async (input: VendorInput, currency: string): Promise<VendorRow> => {
  const rows = await db
    .insert(vendors)
    .values({ ...input, currency })
    .returning()
  const row = rows[0]
  if (!row) throw new Error('addVendor: insert returned no row')
  return row
}

export const updateVendor = async (input: VendorInput & { vendorId: string }): Promise<boolean> => {
  const { weddingId, vendorId, ...patch } = input
  const result = await db
    .update(vendors)
    .set({ ...patch, updatedAt: new Date() })
    .where(and(eq(vendors.id, vendorId), eq(vendors.weddingId, weddingId)))
    .returning({ id: vendors.id })
  return result.length > 0
}

export const deleteVendor = async (weddingId: string, vendorId: string): Promise<boolean> => {
  const result = await db
    .delete(vendors)
    .where(and(eq(vendors.id, vendorId), eq(vendors.weddingId, weddingId)))
    .returning({ id: vendors.id })
  return result.length > 0
}

type RecordPaymentInput = {
  weddingId: string
  vendorId: string
  kind: 'advance' | 'installment' | 'final'
  amountMinor: number
  currency: string
  dueDate?: string
  markPaid: boolean
}

export const recordPayment = async (input: RecordPaymentInput): Promise<string> => {
  const rows = await db
    .insert(vendorPayments)
    .values({
      weddingId: input.weddingId,
      vendorId: input.vendorId,
      kind: input.kind,
      amountMinor: input.amountMinor,
      currency: input.currency,
      dueDate: input.dueDate ?? null,
      paidAt: input.markPaid ? new Date() : null,
      status: input.markPaid ? 'paid' : 'planned',
    })
    .returning({ id: vendorPayments.id })
  const id = rows[0]?.id
  if (!id) throw new Error('recordPayment: insert returned no row')
  return id
}

export const markPaymentPaid = async (weddingId: string, paymentId: string): Promise<boolean> => {
  const result = await db
    .update(vendorPayments)
    .set({ paidAt: new Date(), status: 'paid', updatedAt: new Date() })
    .where(and(eq(vendorPayments.id, paymentId), eq(vendorPayments.weddingId, weddingId)))
    .returning({ id: vendorPayments.id })
  return result.length > 0
}
