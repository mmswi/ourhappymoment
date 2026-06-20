import { subscribe } from '@/lib/events/subscribe'
import { invalidateRsvp } from '@/lib/redis/cache'

// Guest changes shift the derived counts — invalidate the rsvp-stats / menu-summary / analytics
// caches (idempotent; safe on redelivery). The action also invalidates synchronously; this covers
// async fan-out and is where analytics rollups will hook (TODO: enqueue analytics.rollup_due).
const handleGuestChange = async (payload: { weddingId: string }): Promise<void> => {
  await invalidateRsvp(payload.weddingId)
}

subscribe('guest.added', handleGuestChange)
subscribe('guest.updated', handleGuestChange)
subscribe('guest.imported', handleGuestChange)
