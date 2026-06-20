'use server'

import { revalidatePath } from 'next/cache'
import { recordRsvp, reopenRsvp } from '@/features/rsvp/server/mutations'
import { reopenRsvpSchema, submitRsvpSchema } from '@/features/rsvp/validation'
import { authorizeGuest, authorizeMember } from '@/lib/auth/access'
import { emit } from '@/lib/events/emit'
import { withAction } from '@/lib/observability/action-wrapper'
import { type ActionResult, invalid, notFound, ok, rateLimited } from '@/lib/observability/result'
import { invalidateRsvp } from '@/lib/redis/cache'
import { checkRateLimit } from '@/lib/redis/rate-limit'

// Guest submits their OWN household's response (rsvp.submitOwn). The session — not the payload —
// supplies weddingId + group, so a guest can never touch another household (01 §1).
export const submitRsvpAction = async (raw: unknown): Promise<ActionResult<{ status: string }>> =>
  withAction('rsvp.submit', async () => {
    const parsed = submitRsvpSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)

    const access = await authorizeGuest('rsvp.submitOwn')
    if (!access.ok) return access.error

    const limit = await checkRateLimit('rsvpSubmit', access.guestGroupId)
    if (!limit.ok) return rateLimited(limit.retryAfterSeconds)

    const result = await recordRsvp({
      ...parsed.data,
      weddingId: access.weddingId,
      guestGroupId: access.guestGroupId,
    })

    await emit(result.isFirstResponse ? 'rsvp.submitted' : 'rsvp.updated', {
      weddingId: access.weddingId,
      guestGroupId: access.guestGroupId,
      status: result.status,
    })
    await invalidateRsvp(access.weddingId)
    return ok({ status: result.status })
  })

// Couple/planner re-opens a household's RSVP back to pending (01 §4).
export const reopenRsvpAction = async (raw: unknown): Promise<ActionResult<{ reopened: true }>> =>
  withAction('rsvp.reopen', async () => {
    const parsed = reopenRsvpSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)

    const access = await authorizeMember(parsed.data.weddingId, 'rsvp.viewAll')
    if (!access.ok) return access.error

    const didReopen = await reopenRsvp(parsed.data.weddingId, parsed.data.guestGroupId)
    if (!didReopen) return notFound()

    await emit('rsvp.updated', {
      weddingId: parsed.data.weddingId,
      guestGroupId: parsed.data.guestGroupId,
      status: 'pending',
    })
    await invalidateRsvp(parsed.data.weddingId)
    revalidatePath(`/weddings/${parsed.data.weddingId}/rsvp`)
    return ok({ reopened: true })
  })
