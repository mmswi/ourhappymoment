import { describe, expect, it } from 'bun:test'
import { slugify, withSuffix } from '@/features/weddings/domain/slug'

describe('slugify', () => {
  it('renders "&" as the Romanian "si"', () => {
    expect(slugify('Mihai & Andreea')).toBe('mihai-si-andreea')
  })

  it('folds Romanian diacritics', () => {
    expect(slugify('Ștefan și Anca')).toBe('stefan-si-anca')
    expect(slugify('Mărioara Țăndărei')).toBe('marioara-tandarei')
    expect(slugify('Înțelept Câmpul')).toBe('intelept-campul')
  })

  it('collapses separators and trims', () => {
    expect(slugify('  Ana   &   George!!  ')).toBe('ana-si-george')
  })

  it('falls back when nothing survives', () => {
    expect(slugify('!!!')).toBe('wedding')
  })
})

describe('withSuffix', () => {
  it('leaves the base unchanged for n<=1 and appends otherwise', () => {
    expect(withSuffix('mihai-si-andreea', 1)).toBe('mihai-si-andreea')
    expect(withSuffix('mihai-si-andreea', 3)).toBe('mihai-si-andreea-3')
  })
})
