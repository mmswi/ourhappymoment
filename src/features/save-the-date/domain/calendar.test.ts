import { describe, expect, it } from 'bun:test'
import { buildIcs } from '@/features/save-the-date/domain/calendar'

describe('buildIcs', () => {
  it('builds a VEVENT from the UTC event date', () => {
    const ics = buildIcs({
      coupleNames: 'Mihai & Andreea',
      eventDate: new Date('2026-09-01T12:00:00Z'),
      url: 'https://app/mihai',
      uid: 'std-123',
    })
    expect(ics).toContain('BEGIN:VEVENT')
    expect(ics).toContain('DTSTART:20260901T120000Z')
    expect(ics).toContain('SUMMARY:Mihai & Andreea')
    expect(ics).toContain('UID:std-123')
    expect(ics).toContain('END:VCALENDAR')
  })
})
