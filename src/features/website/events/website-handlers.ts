import { seedDefaultSite } from '@/features/website/server/mutations'
import { getPublicSite } from '@/features/website/server/queries'
import { subscribe } from '@/lib/events/subscribe'
import { invalidateWeddingSite } from '@/lib/redis/cache'

// New wedding → seed a default page + starter sections (idempotent).
subscribe('wedding.created', async (payload) => {
  await seedDefaultSite(payload.weddingId)
})

// Publish → recompute + warm cache:wedding-site:<slug> so the first guest hit is fast (idempotent).
// TODO(18): notify members on publish (needs 09 member notifications).
subscribe('wedding.published', async (payload) => {
  await invalidateWeddingSite(payload.slug)
  await getPublicSite(payload.slug)
})
