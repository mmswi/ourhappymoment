import { describe, expect, it } from 'bun:test'
import { computeBaseline, type PredictionFeatures } from '@/features/ai-prediction/domain/baseline'

const base: PredictionFeatures = {
  invitedGroups: 10,
  invitedGuests: 30,
  pendingGroups: 4,
  attendingGuests: 12,
  responseRate: 0.6,
  mealCounts: { 'menu-a': 8, 'menu-b': 4 },
  accommodationRequests: 3,
}

describe('computeBaseline', () => {
  it('point lies within [min, max] and applies the no-show + pending priors', () => {
    const out = computeBaseline(base)
    // confirmedAfterNoShow = 12 * 0.95 = 11.4 → min 11
    expect(out.expectedMin).toBe(11)
    // avgGroupSize = 3; pendingHeads = 12; max = 12 + 12 = 24
    expect(out.expectedMax).toBe(24)
    // point = round(11.4 + 12*0.6) = round(18.6) = 19
    expect(out.expectedPoint).toBe(19)
    expect(out.expectedPoint).toBeGreaterThanOrEqual(out.expectedMin)
    expect(out.expectedPoint).toBeLessThanOrEqual(out.expectedMax)
    expect(out.noShowProbabilityPercent).toBe(5)
  })

  it('confidence tracks response rate', () => {
    expect(computeBaseline({ ...base, responseRate: 0.9 }).confidence).toBe('high')
    expect(computeBaseline({ ...base, responseRate: 0.5 }).confidence).toBe('medium')
    expect(computeBaseline({ ...base, responseRate: 0.1 }).confidence).toBe('low')
  })

  it('scales meal estimates to the point estimate (predicted, not actual)', () => {
    const out = computeBaseline(base)
    // scale = 19/12 ≈ 1.583; menu-a 8 → 13, menu-b 4 → 6
    expect(out.mealEstimates['menu-a']).toBe(13)
    expect(out.mealEstimates['menu-b']).toBe(6)
  })

  it('handles zero confirmed without dividing by zero', () => {
    const out = computeBaseline({ ...base, attendingGuests: 0, mealCounts: {} })
    expect(out.expectedMin).toBe(0)
    expect(Number.isFinite(out.expectedPoint)).toBe(true)
  })
})
