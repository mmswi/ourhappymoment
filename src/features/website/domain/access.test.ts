import { describe, expect, it } from 'bun:test'
import { resolvePublicAccess } from '@/features/website/domain/access'

describe('resolvePublicAccess', () => {
  it('draft never renders publicly (no leak)', () => {
    expect(resolvePublicAccess({ status: 'draft', visibility: 'public' })).toEqual({
      canRender: false,
      isIndexable: false,
    })
    expect(resolvePublicAccess({ status: 'draft', visibility: 'unlisted' }).canRender).toBe(false)
  })

  it('published public renders + indexable', () => {
    expect(resolvePublicAccess({ status: 'published', visibility: 'public' })).toEqual({
      canRender: true,
      isIndexable: true,
    })
  })

  it('published unlisted renders but is not indexable (noindex)', () => {
    expect(resolvePublicAccess({ status: 'published', visibility: 'unlisted' })).toEqual({
      canRender: true,
      isIndexable: false,
    })
  })

  it('archived does not render', () => {
    expect(resolvePublicAccess({ status: 'archived', visibility: 'public' }).canRender).toBe(false)
  })
})
