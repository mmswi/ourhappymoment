import { describe, expect, it } from 'bun:test'
import { statusAfterProcessing } from '@/features/gallery/domain/moderation'

describe('statusAfterProcessing', () => {
  it('auto publishes, manual holds', () => {
    expect(statusAfterProcessing('auto')).toBe('approved')
    expect(statusAfterProcessing('manual')).toBe('pending')
  })
})
