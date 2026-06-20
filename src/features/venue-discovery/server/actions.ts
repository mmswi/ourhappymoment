'use server'

import { revalidatePath } from 'next/cache'
import { removeSavedVenue, saveVenue } from '@/features/venue-discovery/server/mutations'
import { removeSavedVenueSchema, saveVenueSchema } from '@/features/venue-discovery/validation'
import { authorizeMember } from '@/lib/auth/access'
import { getPrincipal } from '@/lib/auth/session'
import { withAction } from '@/lib/observability/action-wrapper'
import { type ActionResult, invalid, notFound, ok, unauthorized } from '@/lib/observability/result'

export const saveVenueAction = async (raw: unknown): Promise<ActionResult<{ saved: true }>> =>
  withAction('venue.save', async () => {
    const parsed = saveVenueSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    // Save is wedding-scoped (member-only) even though the directory read is global.
    const access = await authorizeMember(parsed.data.weddingId, 'venue.save')
    if (!access.ok) return access.error
    const principal = await getPrincipal()
    if (principal.type !== 'user') return unauthorized()
    await saveVenue(parsed.data.weddingId, parsed.data.venueId, principal.userId, parsed.data.notes)
    revalidatePath(`/weddings/${parsed.data.weddingId}/venues`)
    return ok({ saved: true })
  })

export const removeSavedVenueAction = async (
  raw: unknown,
): Promise<ActionResult<{ removed: true }>> =>
  withAction('venue.remove', async () => {
    const parsed = removeSavedVenueSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'venue.save')
    if (!access.ok) return access.error
    const didRemove = await removeSavedVenue(parsed.data.weddingId, parsed.data.savedVenueId)
    if (!didRemove) return notFound()
    revalidatePath(`/weddings/${parsed.data.weddingId}/venues`)
    return ok({ removed: true })
  })
