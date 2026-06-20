import { describe, expect, it } from 'bun:test'
import {
  dedupeImportRows,
  normalizeEmail,
  normalizeName,
  normalizePhone,
  type ParsedImportRow,
  parseImportRow,
} from '@/features/guests/validation'

describe('normalization', () => {
  it('normalizes phone to E.164 with Romanian default', () => {
    expect(normalizePhone('0721 234 567')).toBe('+40721234567')
    expect(normalizePhone('+40721234567')).toBe('+40721234567')
    expect(normalizePhone('40721234567')).toBe('+40721234567')
    expect(normalizePhone('(0721) 234-567')).toBe('+40721234567')
  })

  it('normalizes email + name', () => {
    expect(normalizeEmail('  Ana@Example.COM ')).toBe('ana@example.com')
    expect(normalizeName('  Ana   Maria  ')).toBe('Ana Maria')
  })
})

describe('parseImportRow', () => {
  it('parses a valid row and derives group label from last name when absent', () => {
    const result = parseImportRow({ firstName: 'Ana', lastName: 'Popescu', phone: '0721234567' })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.row.groupLabel).toBe('Popescu')
      expect(result.row.phone).toBe('+40721234567')
      expect(result.row.ageBand).toBe('adult')
    }
  })

  it('collects errors for missing required names', () => {
    const result = parseImportRow({ firstName: '', lastName: '' })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.length).toBe(2)
  })

  it('maps Romanian age labels', () => {
    const result = parseImportRow({ firstName: 'Ion', lastName: 'X', varsta: 'copil' })
    expect(result.ok && result.row.ageBand).toBe('child')
  })
})

describe('dedupeImportRows', () => {
  it('dedupes by email then phone', () => {
    const rows: ParsedImportRow[] = [
      { groupLabel: 'A', firstName: 'Ana', lastName: 'P', email: 'a@x.com', ageBand: 'adult' },
      { groupLabel: 'A', firstName: 'Ana', lastName: 'P', email: 'a@x.com', ageBand: 'adult' },
      { groupLabel: 'B', firstName: 'Ion', lastName: 'M', phone: '+40721', ageBand: 'adult' },
    ]
    expect(dedupeImportRows(rows)).toHaveLength(2)
  })
})
