import 'server-only'
import { and, eq } from 'drizzle-orm'
import { guests } from '@/features/guests/schema/guests'
import { menuIdsForWedding } from '@/features/menu/server/mutations'
import { rsvps } from '@/features/rsvp/schema/rsvps'
import type { SubmitRsvpInput } from '@/features/rsvp/validation'
import { db, withTransaction } from '@/lib/db/client'

type RecordRsvpInput = SubmitRsvpInput & {
  weddingId: string
  guestGroupId: string
}

export type RecordRsvpResult = {
  status: 'confirmed' | 'declined'
  isFirstResponse: boolean
}

// Transaction: upsert the household rsvp row + apply per-person guest updates, enforcing the state
// machine (01 §4) and the same-group/same-wedding invariants (ids are attacker-controlled).
export const recordRsvp = async (input: RecordRsvpInput): Promise<RecordRsvpResult> => {
  return withTransaction(async (tx) => {
    // The group's own guest ids — the hard scope for any per-person update.
    const groupGuests = await tx
      .select({ id: guests.id })
      .from(guests)
      .where(
        and(eq(guests.guestGroupId, input.guestGroupId), eq(guests.weddingId, input.weddingId)),
      )
    const allowedGuestIds = new Set(groupGuests.map((g) => g.id))
    // A chosen menuId MUST belong to this wedding (ids are attacker-controlled — tenancy guard).
    const validMenuIds = await menuIdsForWedding(input.weddingId)

    const existing = await tx
      .select({ id: rsvps.id, respondedAt: rsvps.respondedAt })
      .from(rsvps)
      .where(eq(rsvps.guestGroupId, input.guestGroupId))
      .limit(1)
    const isFirstResponse = !existing[0]?.respondedAt

    const status: 'confirmed' | 'declined' = input.decision === 'accept' ? 'confirmed' : 'declined'
    const now = new Date()

    const rsvpValues = {
      weddingId: input.weddingId,
      guestGroupId: input.guestGroupId,
      status,
      respondedAt: now,
      message: input.message,
      needsAccommodation: input.needsAccommodation,
      needsTransport: input.needsTransport,
      updatedAt: now,
    }
    await tx
      .insert(rsvps)
      .values(rsvpValues)
      .onConflictDoUpdate({ target: rsvps.guestGroupId, set: rsvpValues })

    if (input.decision === 'decline') {
      // Every household member marked not attending (01 §4).
      await tx
        .update(guests)
        .set({ isAttending: false, updatedAt: now })
        .where(
          and(eq(guests.guestGroupId, input.guestGroupId), eq(guests.weddingId, input.weddingId)),
        )
    } else {
      for (const response of input.guests ?? []) {
        if (!allowedGuestIds.has(response.guestId)) continue // ignore ids outside the group
        await tx
          .update(guests)
          .set({
            isAttending: response.isAttending,
            ageBand: response.ageBand,
            // Drop a menuId that isn't this wedding's (never persist a cross-tenant reference).
            menuId: response.menuId && validMenuIds.has(response.menuId) ? response.menuId : null,
            dietary: response.dietary,
            updatedAt: now,
          })
          .where(and(eq(guests.id, response.guestId), eq(guests.weddingId, input.weddingId)))
      }
    }

    return { status, isFirstResponse }
  })
}

// Couple-initiated re-open → back to pending, clear responses (01 §4).
export const reopenRsvp = async (weddingId: string, guestGroupId: string): Promise<boolean> => {
  return withTransaction(async (tx) => {
    const updated = await tx
      .update(rsvps)
      .set({ status: 'pending', respondedAt: null, updatedAt: new Date() })
      .where(and(eq(rsvps.guestGroupId, guestGroupId), eq(rsvps.weddingId, weddingId)))
      .returning({ id: rsvps.id })
    if (updated.length === 0) return false
    await tx
      .update(guests)
      .set({ isAttending: null, updatedAt: new Date() })
      .where(and(eq(guests.guestGroupId, guestGroupId), eq(guests.weddingId, weddingId)))
    return true
  })
}
