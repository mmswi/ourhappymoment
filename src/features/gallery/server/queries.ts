import 'server-only'
import { and, desc, eq } from 'drizzle-orm'
import type { ModerationMode } from '@/features/gallery/domain/moderation'
import { gallerySettings } from '@/features/gallery/schema/gallery-settings'
import { photos } from '@/features/gallery/schema/photos'
import { db } from '@/lib/db/client'

export type PhotoRow = typeof photos.$inferSelect

const listByStatus = (weddingId: string, status: 'pending' | 'approved', limit: number) =>
  db
    .select()
    .from(photos)
    .where(and(eq(photos.weddingId, weddingId), eq(photos.status, status)))
    .orderBy(desc(photos.createdAt))
    .limit(limit)

// Feed = approved media, newest first. TODO(25): keyset cursor + Redis first-page cache.
export const listFeed = (weddingId: string, limit = 24): Promise<PhotoRow[]> =>
  listByStatus(weddingId, 'approved', limit)

export const listPending = (weddingId: string, limit = 48): Promise<PhotoRow[]> =>
  listByStatus(weddingId, 'pending', limit)

export const getModerationMode = async (weddingId: string): Promise<ModerationMode> => {
  const rows = await db
    .select({ mode: gallerySettings.moderationMode })
    .from(gallerySettings)
    .where(eq(gallerySettings.weddingId, weddingId))
    .limit(1)
  return rows[0]?.mode ?? 'manual'
}
