'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import {
  assignRoom,
  createAccommodation,
  createRoom,
  deleteAccommodation,
  unassign,
} from '@/features/accommodation/server/mutations'
import {
  accommodationSchema,
  assignRoomSchema,
  roomSchema,
} from '@/features/accommodation/validation'
import { authorizeMember } from '@/lib/auth/access'
import { emit } from '@/lib/events/emit'
import { withAction } from '@/lib/observability/action-wrapper'
import { type ActionResult, conflict, invalid, notFound, ok } from '@/lib/observability/result'
import { invalidatePrefix } from '@/lib/redis/cache'
import { cacheKey } from '@/lib/redis/keys'

const refresh = async (weddingId: string): Promise<void> => {
  await invalidatePrefix(cacheKey.analytics(weddingId, ''))
  revalidatePath(`/weddings/${weddingId}/accommodation`)
}

export const createAccommodationAction = async (
  raw: unknown,
): Promise<ActionResult<{ id: string }>> =>
  withAction('accommodation.create', async () => {
    const parsed = accommodationSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'accommodation.manage')
    if (!access.ok) return access.error
    const row = await createAccommodation(parsed.data)
    await refresh(parsed.data.weddingId)
    return ok({ id: row.id })
  })

export const createRoomAction = async (raw: unknown): Promise<ActionResult<{ id: string }>> =>
  withAction('accommodation.createRoom', async () => {
    const parsed = roomSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'accommodation.manage')
    if (!access.ok) return access.error
    const id = await createRoom(parsed.data)
    await refresh(parsed.data.weddingId)
    return ok({ id })
  })

export const assignRoomAction = async (raw: unknown): Promise<ActionResult<{ id: string }>> =>
  withAction('accommodation.assign', async () => {
    const parsed = assignRoomSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'accommodation.manage')
    if (!access.ok) return access.error
    const result = await assignRoom(parsed.data)
    if (!result.ok) {
      return result.reason === 'over_capacity'
        ? conflict('errors.accommodation.overCapacity')
        : notFound()
    }
    await emit('accommodation.assigned', {
      weddingId: parsed.data.weddingId,
      assignmentId: result.id,
    })
    await refresh(parsed.data.weddingId)
    return ok({ id: result.id })
  })

const removeSchema = z.object({ weddingId: z.uuid(), assignmentId: z.uuid() })
export const unassignAction = async (raw: unknown): Promise<ActionResult<{ removed: true }>> =>
  withAction('accommodation.unassign', async () => {
    const parsed = removeSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'accommodation.manage')
    if (!access.ok) return access.error
    const didRemove = await unassign(parsed.data.weddingId, parsed.data.assignmentId)
    if (!didRemove) return notFound()
    await refresh(parsed.data.weddingId)
    return ok({ removed: true })
  })

const deleteSchema = z.object({ weddingId: z.uuid(), accommodationId: z.uuid() })
export const deleteAccommodationAction = async (
  raw: unknown,
): Promise<ActionResult<{ deleted: true }>> =>
  withAction('accommodation.delete', async () => {
    const parsed = deleteSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'accommodation.manage')
    if (!access.ok) return access.error
    const didDelete = await deleteAccommodation(parsed.data.weddingId, parsed.data.accommodationId)
    if (!didDelete) return notFound()
    await refresh(parsed.data.weddingId)
    return ok({ deleted: true })
  })
