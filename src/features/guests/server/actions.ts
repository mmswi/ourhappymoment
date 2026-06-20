'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import {
  addGuest,
  addGuestGroup,
  deleteGuest,
  deleteGuestGroup,
  updateGuest,
} from '@/features/guests/server/mutations'
import {
  guestGroupSchema,
  guestSchema,
  normalizeEmail,
  normalizePhone,
  updateGuestSchema,
} from '@/features/guests/validation'
import { authorizeMember } from '@/lib/auth/access'
import { emit } from '@/lib/events/emit'
import { withAction } from '@/lib/observability/action-wrapper'
import { type ActionResult, invalid, notFound, ok } from '@/lib/observability/result'
import { invalidateRsvp } from '@/lib/redis/cache'

const refreshGuests = async (weddingId: string): Promise<void> => {
  await invalidateRsvp(weddingId)
  revalidatePath(`/weddings/${weddingId}/guests`)
}

const normOptionalEmail = (value?: string): string | undefined =>
  value ? normalizeEmail(value) : undefined
const normOptionalPhone = (value?: string): string | undefined =>
  value ? normalizePhone(value) : undefined

export const addGuestGroupAction = async (raw: unknown): Promise<ActionResult<{ id: string }>> =>
  withAction('guest.addGroup', async () => {
    const parsed = guestGroupSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'guest.manage')
    if (!access.ok) return access.error
    const group = await addGuestGroup({
      ...parsed.data,
      primaryContactEmail: normOptionalEmail(parsed.data.primaryContactEmail),
      primaryContactPhone: normOptionalPhone(parsed.data.primaryContactPhone),
    })
    await refreshGuests(parsed.data.weddingId)
    return ok({ id: group.id })
  })

export const addGuestAction = async (raw: unknown): Promise<ActionResult<{ id: string }>> =>
  withAction('guest.add', async () => {
    const parsed = guestSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'guest.manage')
    if (!access.ok) return access.error
    const guest = await addGuest({
      ...parsed.data,
      email: normOptionalEmail(parsed.data.email),
      phone: normOptionalPhone(parsed.data.phone),
    })
    if (!guest) return notFound() // group not in this wedding
    await emit('guest.added', { weddingId: parsed.data.weddingId, guestId: guest.id })
    await refreshGuests(parsed.data.weddingId)
    return ok({ id: guest.id })
  })

const updateGuestActionSchema = updateGuestSchema.extend({ weddingId: z.uuid() })

export const updateGuestAction = async (raw: unknown): Promise<ActionResult<{ updated: true }>> =>
  withAction('guest.update', async () => {
    const parsed = updateGuestActionSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'guest.manage')
    if (!access.ok) return access.error
    const didUpdate = await updateGuest({
      ...parsed.data,
      email: normOptionalEmail(parsed.data.email),
      phone: normOptionalPhone(parsed.data.phone),
    })
    if (!didUpdate) return notFound()
    await emit('guest.updated', { weddingId: parsed.data.weddingId, guestId: parsed.data.guestId })
    await refreshGuests(parsed.data.weddingId)
    return ok({ updated: true })
  })

const idScopeSchema = z.object({ weddingId: z.uuid(), guestId: z.uuid() })
export const deleteGuestAction = async (raw: unknown): Promise<ActionResult<{ deleted: true }>> =>
  withAction('guest.delete', async () => {
    const parsed = idScopeSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'guest.manage')
    if (!access.ok) return access.error
    const didDelete = await deleteGuest(parsed.data.weddingId, parsed.data.guestId)
    if (!didDelete) return notFound()
    await emit('guest.updated', { weddingId: parsed.data.weddingId, guestId: parsed.data.guestId })
    await refreshGuests(parsed.data.weddingId)
    return ok({ deleted: true })
  })

const groupScopeSchema = z.object({ weddingId: z.uuid(), groupId: z.uuid() })
export const deleteGuestGroupAction = async (
  raw: unknown,
): Promise<ActionResult<{ deleted: true }>> =>
  withAction('guest.deleteGroup', async () => {
    const parsed = groupScopeSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'guest.manage')
    if (!access.ok) return access.error
    const didDelete = await deleteGuestGroup(parsed.data.weddingId, parsed.data.groupId)
    if (!didDelete) return notFound()
    await refreshGuests(parsed.data.weddingId)
    return ok({ deleted: true })
  })
