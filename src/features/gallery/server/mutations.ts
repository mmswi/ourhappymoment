import 'server-only'
import { and, eq } from 'drizzle-orm'
import { statusAfterProcessing } from '@/features/gallery/domain/moderation'
import { galleryExports } from '@/features/gallery/schema/gallery-exports'
import { gallerySettings } from '@/features/gallery/schema/gallery-settings'
import { photos } from '@/features/gallery/schema/photos'
import { db } from '@/lib/db/client'

export type PhotoRow = typeof photos.$inferSelect

type CreatePhotoInput = {
  weddingId: string
  uploadedByGuestId?: string
  storageKey: string
  type: 'photo' | 'video'
  contentType?: string
  size?: number
  caption?: string
}

export const createPhoto = async (input: CreatePhotoInput): Promise<string> => {
  const rows = await db
    .insert(photos)
    .values({ ...input, status: 'pending' })
    .returning({ id: photos.id })
  const id = rows[0]?.id
  if (!id) throw new Error('createPhoto: insert returned no row')
  return id
}

// 10 §5 write-back seam: after processing, set derivative keys + the auto/manual status. Idempotent.
type AttachInput = {
  weddingId: string
  photoId: string
  thumbnailKey?: string
  width?: number
  height?: number
  duration?: number
}
export const attachProcessedMedia = async (
  input: AttachInput,
  mode: 'auto' | 'manual',
): Promise<'approved' | 'pending'> => {
  const status = statusAfterProcessing(mode)
  await db
    .update(photos)
    .set({
      thumbnailKey: input.thumbnailKey,
      width: input.width,
      height: input.height,
      duration: input.duration,
      status,
      updatedAt: new Date(),
    })
    .where(and(eq(photos.id, input.photoId), eq(photos.weddingId, input.weddingId)))
  return status
}

export const setPhotoModeration = async (
  weddingId: string,
  photoId: string,
  decision: 'approve' | 'reject',
  approvedBy: string,
): Promise<boolean> => {
  const status = decision === 'approve' ? 'approved' : 'rejected'
  const result = await db
    .update(photos)
    .set({ status, approvedBy, approvedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(photos.id, photoId), eq(photos.weddingId, weddingId)))
    .returning({ id: photos.id })
  return result.length > 0
}

export const setModerationMode = async (
  weddingId: string,
  mode: 'auto' | 'manual',
): Promise<void> => {
  await db
    .insert(gallerySettings)
    .values({ weddingId, moderationMode: mode })
    .onConflictDoUpdate({
      target: gallerySettings.weddingId,
      set: { moderationMode: mode, updatedAt: new Date() },
    })
}

export const createExport = async (weddingId: string, requestedBy: string): Promise<string> => {
  const rows = await db
    .insert(galleryExports)
    .values({ weddingId, requestedBy, status: 'requested' })
    .returning({ id: galleryExports.id })
  const id = rows[0]?.id
  if (!id) throw new Error('createExport: insert returned no row')
  return id
}
