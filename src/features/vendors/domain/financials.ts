// Single source of vendor money + status math (mirrors rsvp/domain/tally). All integer minor
// units — no floats. Overdue is DERIVED at read (a payment goes overdue without a write).

export type PaymentLike = {
  amountMinor: number
  currency: string
  dueDate: string | null // ISO date
  paidAt: Date | null
}

export type VendorLike = {
  contractValueMinor: number
  currency: string
}

export type PaymentStatus = 'planned' | 'paid' | 'overdue'

export const paymentStatusAt = (payment: PaymentLike, asOf: Date): PaymentStatus => {
  if (payment.paidAt) return 'paid'
  const hasDue = payment.dueDate !== null
  const isOverdue = hasDue && new Date(payment.dueDate as string).getTime() < asOf.getTime()
  return isOverdue ? 'overdue' : 'planned'
}

export const remainingMinor = (contractValueMinor: number, payments: PaymentLike[]): number => {
  const paid = payments.filter((p) => p.paidAt !== null).reduce((sum, p) => sum + p.amountMinor, 0)
  return contractValueMinor - paid
}

export type CurrencyTotals = {
  committed: number
  paid: number
  remaining: number
  overdue: number
}

// Totals per currency (MVP: one group, since a wedding is single-currency — forward-compat guard).
export const summarizeByCurrency = (
  vendors: VendorLike[],
  payments: PaymentLike[],
  asOf: Date,
): Map<string, CurrencyTotals> => {
  const totals = new Map<string, CurrencyTotals>()
  const ensure = (currency: string): CurrencyTotals => {
    const existing = totals.get(currency)
    if (existing) return existing
    const fresh = { committed: 0, paid: 0, remaining: 0, overdue: 0 }
    totals.set(currency, fresh)
    return fresh
  }

  for (const vendor of vendors) {
    ensure(vendor.currency).committed += vendor.contractValueMinor
  }
  for (const payment of payments) {
    const bucket = ensure(payment.currency)
    const status = paymentStatusAt(payment, asOf)
    if (status === 'paid') bucket.paid += payment.amountMinor
    else if (status === 'overdue') bucket.overdue += payment.amountMinor
  }
  for (const bucket of totals.values()) {
    bucket.remaining = bucket.committed - bucket.paid
  }
  return totals
}
