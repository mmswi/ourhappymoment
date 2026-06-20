'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import {
  createExport,
  createPhoto,
  setModerationMode,
  setPhotoModeration,
} from '@/features/gallery/server/mutations'
import { authorizeGuest, authorizeMember } from '@/lib/auth/access'
import { getPrincipal } from '@/lib/auth/session'
import { emit } from '@/lib/events/emit'
import { withAction } from '@/lib/observability/action-wrapper'
import { type ActionResult, invalid, notFound, ok, unauthorized } from '@/lib/observability/result'

// Called by 10's /complete after the guest uploads bytes to R2 (deferred). Records the row + emits
// photo.uploaded so the media pipeline processes it.
const completeUploadSchema = z.object({
  storageKey: z.string().min(1),
  type: z.enum(['photo', 'video']),
  contentType: z.string().optional(),
  size: z.coerce.number().int().optional(),
  caption: z.string().max(500).optional(),
})
export const completeGalleryUploadAction = async (
  raw: unknown,
): Promise<ActionResult<{ id: string }>> =>
  withAction('gallery.completeUpload', async () => {
    const parsed = completeUploadSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeGuest('gallery.upload')
    if (!access.ok) return access.error
    const id = await createPhoto({
      weddingId: access.weddingId,
      uploadedByGuestId: access.guestId,
      ...parsed.data,
    })
    await emit('photo.uploaded', { weddingId: access.weddingId, photoId: id })
    return ok({ id })
  })

const moderateSchema = z.object({
  weddingId: z.uuid(),
  photoId: z.uuid(),
  decision: z.enum(['approve', 'reject']),
})
export const moderatePhotoAction = async (
  raw: unknown,
): Promise<ActionResult<{ moderated: true }>> =>
  withAction('gallery.moderate', async () => {
    const parsed = moderateSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'gallery.moderate')
    if (!access.ok) return access.error
    const principal = await getPrincipal()
    if (principal.type !== 'user') return unauthorized()
    const didModerate = await setPhotoModeration(
      parsed.data.weddingId,
      parsed.data.photoId,
      parsed.data.decision,
      principal.userId,
    )
    if (!didModerate) return notFound()
    await emit(parsed.data.decision === 'approve' ? 'photo.approved' : 'photo.rejected', {
      weddingId: parsed.data.weddingId,
      photoId: parsed.data.photoId,
    })
    revalidatePath(`/weddings/${parsed.data.weddingId}/gallery`)
    return ok({ moderated: true })
  })

const modeSchema = z.object({ weddingId: z.uuid(), mode: z.enum(['auto', 'manual']) })
export const setModerationModeAction = async (raw: unknown): Promise<ActionResult<{ set: true }>> =>
  withAction('gallery.setMode', async () => {
    const parsed = modeSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'gallery.moderate')
    if (!access.ok) return access.error
    await setModerationMode(parsed.data.weddingId, parsed.data.mode)
    revalidatePath(`/weddings/${parsed.data.weddingId}/gallery`)
    return ok({ set: true })
  })

const exportSchema = z.object({ weddingId: z.uuid() })
export const requestGalleryExportAction = async (
  raw: unknown,
): Promise<ActionResult<{ exportId: string }>> =>
  withAction('gallery.export', async () => {
    const parsed = exportSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'gallery.moderate')
    if (!access.ok) return access.error
    const principal = await getPrincipal()
    if (principal.type !== 'user') return unauthorized()
    const exportId = await createExport(parsed.data.weddingId, principal.userId)
    await emit('gallery.export_requested', { weddingId: parsed.data.weddingId, exportId })
    return ok({ exportId })
  })
