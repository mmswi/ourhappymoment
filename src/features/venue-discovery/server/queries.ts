import 'server-only'
import { and, asc, eq, gte, lte, or, type SQL, sql } from 'drizzle-orm'
import { savedVenues } from '@/features/venue-discovery/schema/saved-venues'
import { venues } from '@/features/venue-discovery/schema/venues'
import type { VenueFilters } from '@/features/venue-discovery/validation'
import { db } from '@/lib/db/client'

export type VenueRow = typeof venues.$inferSelect

// GLOBAL read — intentionally NO weddingId filter (the documented tenancy exception, 28).
export const searchVenues = async (filters: VenueFilters, limit = 24): Promise<VenueRow[]> => {
  const conditions: SQL[] = []
  if (filters.city) conditions.push(eq(venues.city, filters.city))
  if (filters.priceBand) conditions.push(eq(venues.priceBand, filters.priceBand))
  if (filters.isIndoor) conditions.push(eq(venues.isIndoor, true))
  if (filters.isOutdoor) conditions.push(eq(venues.isOutdoor, true))
  if (filters.minRating !== undefined) conditions.push(gte(venues.rating, filters.minRating))
  if (filters.capacityFor !== undefined) {
    // capacityFor ∈ [min, max], nulls open-ended.
    const aboveMin = or(
      sql`${venues.capacityMin} is null`,
      lte(venues.capacityMin, filters.capacityFor),
    )
    const belowMax = or(
      sql`${venues.capacityMax} is null`,
      gte(venues.capacityMax, filters.capacityFor),
    )
    if (aboveMin) conditions.push(aboveMin)
    if (belowMax) conditions.push(belowMax)
  }
  const where = conditions.length > 0 ? and(...conditions) : undefined
  return db.select().from(venues).where(where).orderBy(asc(venues.name)).limit(limit)
}

export const getVenue = async (venueId: string): Promise<VenueRow | null> => {
  const rows = await db.select().from(venues).where(eq(venues.id, venueId)).limit(1)
  return rows[0] ?? null
}

export type SavedVenue = { savedVenueId: string; notes: string | null; venue: VenueRow }

export const listSavedVenues = async (weddingId: string): Promise<SavedVenue[]> => {
  const rows = await db
    .select({ saved: savedVenues, venue: venues })
    .from(savedVenues)
    .innerJoin(venues, eq(venues.id, savedVenues.venueId))
    .where(eq(savedVenues.weddingId, weddingId))
  return rows.map((r) => ({ savedVenueId: r.saved.id, notes: r.saved.notes, venue: r.venue }))
}
