import { recomputeReceivedMinor } from '@/features/registry/server/mutations'
import { subscribe } from '@/lib/events/subscribe'
import { invalidate } from '@/lib/redis/cache'
import { cacheKey } from '@/lib/redis/keys'

// Recompute received_minor from the confirmed SUM (idempotent — a pending pledge leaves it
// unchanged; replay is safe) then invalidate the public registry cache.
// TODO(27): notify the couple via 09 messaging (pending vs confirmed copy).
subscribe('registry.contribution_received', async ({ weddingId, itemId }) => {
  await recomputeReceivedMinor(weddingId, itemId)
  await invalidate([cacheKey.registry(weddingId)])
})
