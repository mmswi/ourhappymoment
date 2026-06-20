import type { weddings } from '@/features/weddings/schema/weddings'

export type WeddingRow = typeof weddings.$inferSelect

// What the UI needs about a wedding. Dates serialized to ISO at the boundary (localized at render).
export type WeddingView = {
  id: string
  slug: string
  coupleNames: string
  eventDate: string | null
  defaultLocale: string
  currency: string
  status: string
  visibility: string
}

export const toWeddingView = (row: WeddingRow): WeddingView => ({
  id: row.id,
  slug: row.slug,
  coupleNames: row.coupleNames,
  eventDate: row.eventDate ? row.eventDate.toISOString() : null,
  defaultLocale: row.defaultLocale,
  currency: row.currency,
  status: row.status,
  visibility: row.visibility,
})
