import { subscribe } from '@/lib/events/subscribe'
import { invalidateRsvp } from '@/lib/redis/cache'

// rsvp.submitted/updated shift counts + meal estimates. Invalidate rsvp-stats / menu-summary /
// analytics (idempotent). TODO(29/31): enqueue analytics.rollup_due + prediction refresh here.
const handleRsvpChange = async (payload: { weddingId: string }): Promise<void> => {
  await invalidateRsvp(payload.weddingId)
}

subscribe('rsvp.submitted', handleRsvpChange)
subscribe('rsvp.updated', handleRsvpChange)
