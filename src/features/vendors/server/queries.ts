import 'server-only'
import { and, asc, eq } from 'drizzle-orm'
import { summarizeByCurrency } from '@/features/vendors/domain/financials'
import { vendorPayments } from '@/features/vendors/schema/vendor-payments'
import { vendors } from '@/features/vendors/schema/vendors'
import { db } from '@/lib/db/client'

export type VendorRow = typeof vendors.$inferSelect
export type PaymentRow = typeof vendorPayments.$inferSelect

export type VendorWithFinancials = {
  vendor: VendorRow
  paidMinor: number
  remainingMinor: number
  payments: PaymentRow[]
}

// All vendors + their payments in two reads (no N+1), then compute per-vendor financials in one pass.
export const listVendorsWithFinancials = async (
  weddingId: string,
): Promise<VendorWithFinancials[]> => {
  const [vendorRows, paymentRows] = await Promise.all([
    db.select().from(vendors).where(eq(vendors.weddingId, weddingId)).orderBy(asc(vendors.name)),
    db.select().from(vendorPayments).where(eq(vendorPayments.weddingId, weddingId)),
  ])

  const paymentsByVendor = new Map<string, PaymentRow[]>()
  for (const p of paymentRows) {
    const list = paymentsByVendor.get(p.vendorId) ?? []
    list.push(p)
    paymentsByVendor.set(p.vendorId, list)
  }

  return vendorRows.map((vendor) => {
    const payments = paymentsByVendor.get(vendor.id) ?? []
    const paidMinor = payments
      .filter((p) => p.paidAt !== null)
      .reduce((sum, p) => sum + p.amountMinor, 0)
    return { vendor, paidMinor, remainingMinor: vendor.contractValueMinor - paidMinor, payments }
  })
}

export type CurrencySummary = {
  currency: string
  committed: number
  paid: number
  remaining: number
  overdue: number
}

export const getWeddingVendorSummary = async (weddingId: string): Promise<CurrencySummary[]> => {
  const [vendorRows, paymentRows] = await Promise.all([
    db.select().from(vendors).where(eq(vendors.weddingId, weddingId)),
    db.select().from(vendorPayments).where(eq(vendorPayments.weddingId, weddingId)),
  ])
  const totals = summarizeByCurrency(
    vendorRows.map((v) => ({ contractValueMinor: v.contractValueMinor, currency: v.currency })),
    paymentRows.map((p) => ({
      amountMinor: p.amountMinor,
      currency: p.currency,
      dueDate: p.dueDate,
      paidAt: p.paidAt,
    })),
    new Date(),
  )
  return [...totals.entries()].map(([currency, t]) => ({ currency, ...t }))
}

export const vendorBelongsToWedding = async (
  weddingId: string,
  vendorId: string,
): Promise<boolean> => {
  const rows = await db
    .select({ id: vendors.id })
    .from(vendors)
    .where(and(eq(vendors.id, vendorId), eq(vendors.weddingId, weddingId)))
    .limit(1)
  return rows.length > 0
}
