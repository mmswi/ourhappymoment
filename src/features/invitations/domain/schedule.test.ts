import { describe, expect, it } from 'bun:test'
import {
  computeDelayMs,
  computeFireDate,
  reminderJobId,
} from '@/features/invitations/domain/schedule'

describe('reminder schedule math', () => {
  const eventDate = new Date('2026-09-01T12:00:00Z')

  it('computes the fire date as event − offset days', () => {
    expect(computeFireDate(eventDate, 30).toISOString()).toBe('2026-08-02T12:00:00.000Z')
  })

  it('returns a positive delay for a future fire and null for a past one', () => {
    const now = new Date('2026-08-01T12:00:00Z')
    expect(computeDelayMs(eventDate, 30, now)).toBe(24 * 3600 * 1000) // fires 2026-08-02
    // offset 60 → fires 2026-07-03, already in the past relative to now → null
    expect(computeDelayMs(eventDate, 60, now)).toBeNull()
  })

  it('derives a stable, dedupe-friendly job id', () => {
    const id = reminderJobId('w1', 'r1', new Date('2026-08-02T12:00:00Z'))
    expect(id).toBe('reminder:w1:r1:2026-08-02')
  })
})
