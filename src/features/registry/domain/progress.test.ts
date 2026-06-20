import { describe, expect, it } from 'bun:test'
import { isValidItemShape, progressPercent } from '@/features/registry/domain/progress'

describe('progressPercent', () => {
  it('clamps 0–100 and guards null/zero target', () => {
    expect(progressPercent(5000, 10000)).toBe(50)
    expect(progressPercent(15000, 10000)).toBe(100) // clamped
    expect(progressPercent(5000, 0)).toBe(0)
    expect(progressPercent(5000, null)).toBe(0)
  })
})

describe('isValidItemShape', () => {
  it('honeymoon_fund requires a positive target; others do not', () => {
    expect(isValidItemShape('honeymoon_fund', 100000)).toBe(true)
    expect(isValidItemShape('honeymoon_fund', null)).toBe(false)
    expect(isValidItemShape('cash', null)).toBe(true)
    expect(isValidItemShape('gift', null)).toBe(true)
  })
})
