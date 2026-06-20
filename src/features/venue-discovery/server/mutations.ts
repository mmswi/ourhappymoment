import 'server-only'
import { and, eq } from 'drizzle-orm'
import { savedVenues } from '@/features/venue-discovery/schema/saved-venues'
import { db } from '@/lib/db/client'

// Idempotent save (unique weddingId+venueId). Returns the saved-venue id.
export const saveVenue = async (
  weddingId: string,
  venueId: string,
  savedBy: string,
  notes?: string,
): Promise<void> => {
  await db
    .insert(savedVenues)
    .values({ weddingId, venueId, savedBy, notes: notes ?? null })
    .onConflictDoUpdate({
      target: [savedVenues.weddingId, savedVenues.venueId],
      set: { notes: notes ?? null, updatedAt: new Date() },
    })
}

export const removeSavedVenue = async (
  weddingId: string,
  savedVenueId: string,
): Promise<boolean> => {
  const result = await db
    .delete(savedVenues)
    .where(and(eq(savedVenues.id, savedVenueId), eq(savedVenues.weddingId, weddingId)))
    .returning({ id: savedVenues.id })
  return result.length > 0
}
