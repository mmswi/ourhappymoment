import { attachProcessedMedia } from '@/features/gallery/server/mutations'
import { getModerationMode } from '@/features/gallery/server/queries'
import { emit } from '@/lib/events/emit'
import { subscribe } from '@/lib/events/subscribe'
import { invalidate } from '@/lib/redis/cache'
import { cacheKey } from '@/lib/redis/keys'

// photo.uploaded → 10's media pipeline processes (scan/EXIF/derivatives) then writes back. The real
// pipeline lands with task 10's R2 adapter; here we run the write-back seam directly (no byte work),
// applying the auto/manual moderation status. TODO(10/25): real scan + EXIF strip + derivatives.
subscribe('photo.uploaded', async ({ weddingId, photoId }) => {
  const mode = await getModerationMode(weddingId)
  const status = await attachProcessedMedia({ weddingId, photoId }, mode)
  if (status === 'approved') {
    // Auto-mode publish — the only feed-state change without a human click.
    await emit('photo.approved', { weddingId, photoId })
  }
})

const invalidateFeed = async ({ weddingId }: { weddingId: string }): Promise<void> => {
  await invalidate([cacheKey.galleryFeed(weddingId)])
}
subscribe('photo.approved', invalidateFeed)
subscribe('photo.rejected', invalidateFeed)

// gallery.export_ready (emitted by 10's ZIP job) → notify the requester. TODO(25): wire 09 messaging.
subscribe('gallery.export_ready', async ({ weddingId, exportId }) => {
  // Notification deferred to 09 messaging wiring.
  void weddingId
  void exportId
})
