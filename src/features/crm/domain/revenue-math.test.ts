import { describe, expect, it } from 'bun:test'
import {
  type ClientRevenue,
  clientOutstanding,
  summarizeRevenue,
} from '@/features/crm/domain/revenue-math'

describe('clientOutstanding', () => {
  it('contracted minus collected (minor units, no floats)', () => {
    expect(clientOutstanding(150000, 50000)).toBe(100000) // 1500.00 − 500.00 RON
  })
})

describe('summarizeRevenue', () => {
  it('rolls up agency totals in the org currency only', () => {
    const clients: ClientRevenue[] = [
      { contractValueMinor: 150000, collectedMinor: 50000, currency: 'RON' },
      { contractValueMinor: 200000, collectedMinor: 200000, currency: 'RON' },
      { contractValueMinor: 999999, collectedMinor: 0, currency: 'EUR' }, // excluded
    ]
    expect(summarizeRevenue(clients, 'RON')).toEqual({
      contractedMinor: 350000,
      collectedMinor: 250000,
      outstandingMinor: 100000,
    })
  })

  it('empty org totals to zero', () => {
    expect(summarizeRevenue([], 'RON')).toEqual({
      contractedMinor: 0,
      collectedMinor: 0,
      outstandingMinor: 0,
    })
  })
})
