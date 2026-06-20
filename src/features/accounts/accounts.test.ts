import { describe, expect, it } from 'bun:test'
import { orderUpcoming } from '@/features/accounts/server/queries'
import { passwordSchema } from '@/features/accounts/validation'
import type { WeddingView } from '@/features/weddings/types'

describe('password strength', () => {
  it('requires ≥10 chars with letters and digits', () => {
    expect(passwordSchema.safeParse('short1').success).toBe(false)
    expect(passwordSchema.safeParse('allletters').success).toBe(false) // no digit
    expect(passwordSchema.safeParse('1234567890').success).toBe(false) // no letter
    expect(passwordSchema.safeParse('goodpass123').success).toBe(true)
  })
})

describe('orderUpcoming', () => {
  const make = (id: string, eventDate: string | null): WeddingView => ({
    id,
    slug: id,
    coupleNames: id,
    eventDate,
    defaultLocale: 'ro',
    currency: 'RON',
    status: 'draft',
    visibility: 'unlisted',
  })

  it('keeps only future-dated weddings, soonest first', () => {
    const now = new Date('2026-06-20T00:00:00Z')
    const result = orderUpcoming(
      [
        make('past', '2026-01-01T00:00:00Z'),
        make('soon', '2026-07-01T00:00:00Z'),
        make('later', '2026-09-01T00:00:00Z'),
        make('undated', null),
      ],
      now,
    )
    expect(result.map((w) => w.id)).toEqual(['soon', 'later'])
  })
})
