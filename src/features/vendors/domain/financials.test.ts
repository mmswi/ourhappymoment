import { describe, expect, it } from 'bun:test'
import {
  type PaymentLike,
  paymentStatusAt,
  remainingMinor,
  summarizeByCurrency,
} from '@/features/vendors/domain/financials'

const asOf = new Date('2026-06-20T00:00:00Z')
const pay = (over: Partial<PaymentLike>): PaymentLike => ({
  amountMinor: 100000,
  currency: 'RON',
  dueDate: null,
  paidAt: null,
  ...over,
})

describe('paymentStatusAt', () => {
  it('paid when paid_at set (even if past due)', () => {
    expect(paymentStatusAt(pay({ paidAt: new Date(), dueDate: '2020-01-01' }), asOf)).toBe('paid')
  })
  it('overdue when unpaid + due in the past, planned otherwise', () => {
    expect(paymentStatusAt(pay({ dueDate: '2026-06-19' }), asOf)).toBe('overdue')
    expect(paymentStatusAt(pay({ dueDate: '2026-06-21' }), asOf)).toBe('planned')
    expect(paymentStatusAt(pay({ dueDate: null }), asOf)).toBe('planned')
  })
})

describe('remainingMinor', () => {
  it('contract minus paid (no float drift)', () => {
    const payments = [pay({ amountMinor: 30000, paidAt: new Date() }), pay({ amountMinor: 20000 })]
    expect(remainingMinor(123450, payments)).toBe(123450 - 30000)
  })
})

describe('summarizeByCurrency', () => {
  it('keeps currencies separate and totals committed/paid/remaining/overdue', () => {
    const result = summarizeByCurrency(
      [
        { contractValueMinor: 100000, currency: 'RON' },
        { contractValueMinor: 50000, currency: 'EUR' },
      ],
      [
        pay({ amountMinor: 40000, currency: 'RON', paidAt: new Date() }),
        pay({ amountMinor: 10000, currency: 'RON', dueDate: '2026-06-01' }), // overdue
        pay({ amountMinor: 5000, currency: 'EUR', paidAt: new Date() }),
      ],
      asOf,
    )
    expect(result.get('RON')).toEqual({
      committed: 100000,
      paid: 40000,
      remaining: 60000,
      overdue: 10000,
    })
    expect(result.get('EUR')).toEqual({
      committed: 50000,
      paid: 5000,
      remaining: 45000,
      overdue: 0,
    })
  })
})
