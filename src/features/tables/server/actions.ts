'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import {
  assignSeat,
  createTable,
  deleteTable,
  unassignSeat,
  updateTable,
} from '@/features/tables/server/mutations'
import { assignSeatSchema, tableSchema, updateTableSchema } from '@/features/tables/validation'
import { authorizeMember } from '@/lib/auth/access'
import { withAction } from '@/lib/observability/action-wrapper'
import { type ActionResult, conflict, invalid, notFound, ok } from '@/lib/observability/result'

const refresh = (weddingId: string) => revalidatePath(`/weddings/${weddingId}/tables`)

export const createTableAction = async (raw: unknown): Promise<ActionResult<{ id: string }>> =>
  withAction('table.create', async () => {
    const parsed = tableSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'table.manage')
    if (!access.ok) return access.error
    const table = await createTable(parsed.data)
    refresh(parsed.data.weddingId)
    return ok({ id: table.id })
  })

export const updateTableAction = async (raw: unknown): Promise<ActionResult<{ updated: true }>> =>
  withAction('table.update', async () => {
    const parsed = updateTableSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'table.manage')
    if (!access.ok) return access.error
    const didUpdate = await updateTable(parsed.data)
    if (!didUpdate) return notFound()
    refresh(parsed.data.weddingId)
    return ok({ updated: true })
  })

const deleteSchema = z.object({ weddingId: z.uuid(), tableId: z.uuid() })
export const deleteTableAction = async (raw: unknown): Promise<ActionResult<{ deleted: true }>> =>
  withAction('table.delete', async () => {
    const parsed = deleteSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'table.manage')
    if (!access.ok) return access.error
    const didDelete = await deleteTable(parsed.data.weddingId, parsed.data.tableId)
    if (!didDelete) return notFound()
    refresh(parsed.data.weddingId)
    return ok({ deleted: true })
  })

export const assignSeatAction = async (raw: unknown): Promise<ActionResult<{ assigned: true }>> =>
  withAction('table.assign', async () => {
    const parsed = assignSeatSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'table.manage')
    if (!access.ok) return access.error

    if (parsed.data.tableId === null) {
      await unassignSeat(parsed.data.weddingId, parsed.data.guestId)
      refresh(parsed.data.weddingId)
      return ok({ assigned: true })
    }

    const result = await assignSeat(
      parsed.data.weddingId,
      parsed.data.guestId,
      parsed.data.tableId,
      parsed.data.seatNumber,
    )
    if (!result.ok) {
      return result.reason === 'over_capacity' ? conflict('errors.tables.overCapacity') : notFound()
    }
    refresh(parsed.data.weddingId)
    return ok({ assigned: true })
  })
