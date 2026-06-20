import { describe, expect, it } from 'bun:test'
import { capacityMatches, formatRating } from '@/features/venue-discovery/domain/filters'

describe('capacityMatches', () => {
  it('matches within [min,max] with open-ended nulls', () => {
    expect(capacityMatches(120, 100, 200)).toBe(true)
    expect(capacityMatches(80, 100, 200)).toBe(false)
    expect(capacityMatches(80, null, 200)).toBe(true) // open min
    expect(capacityMatches(500, 100, null)).toBe(true) // open max
    expect(capacityMatches(500, null, null)).toBe(true)
  })
})

describe('formatRating', () => {
  it('renders integer ×100 as 1-decimal stars', () => {
    expect(formatRating(450, 'en')).toBe('4.5★')
    expect(formatRating(500, 'en')).toBe('5.0★')
    expect(formatRating(null, 'en')).toBe('—')
  })
})
