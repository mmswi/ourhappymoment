import { z } from 'zod'

export const venueFiltersSchema = z.object({
  city: z.string().max(120).optional(),
  capacityFor: z.coerce.number().int().positive().optional(),
  priceBand: z.enum(['budget', 'moderate', 'premium', 'luxury']).optional(),
  isIndoor: z.coerce.boolean().optional(),
  isOutdoor: z.coerce.boolean().optional(),
  minRating: z.coerce.number().int().min(0).max(500).optional(),
})
export type VenueFilters = z.infer<typeof venueFiltersSchema>

export const saveVenueSchema = z.object({
  weddingId: z.uuid(),
  venueId: z.uuid(),
  notes: z.string().max(2000).optional(),
})

export const removeSavedVenueSchema = z.object({ weddingId: z.uuid(), savedVenueId: z.uuid() })
