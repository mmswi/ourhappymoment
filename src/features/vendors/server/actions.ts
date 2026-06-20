'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import {
  addVendor,
  deleteVendor,
  markPaymentPaid,
  recordPayment,
} from '@/features/vendors/server/mutations'
import { vendorBelongsToWedding } from '@/features/vendors/server/queries'
import { recordPaymentSchema, vendorSchema } from '@/features/vendors/validation'
import { getWeddingCurrency } from '@/features/weddings/server/queries'
import { authorizeMember } from '@/lib/auth/access'
import { emit } from '@/lib/events/emit'
import { withAction } from '@/lib/observability/action-wrapper'
import { type ActionResult, invalid, notFound, ok } from '@/lib/observability/result'
import { invalidatePrefix } from '@/lib/redis/cache'
import { cacheKey } from '@/lib/redis/keys'

const refresh = async (weddingId: string): Promise<void> => {
  await invalidatePrefix(cacheKey.analytics(weddingId, '')) // "vendor payments remaining" KPI (29)
  revalidatePath(`/weddings/${weddingId}/vendors`)
}

export const addVendorAction = async (raw: unknown): Promise<ActionResult<{ id: string }>> =>
  withAction('vendor.add', async () => {
    const parsed = vendorSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'vendor.manage')
    if (!access.ok) return access.error
    // Currency derived from the wedding (single-currency MVP) — never trust input.
    const currency = (await getWeddingCurrency(parsed.data.weddingId)) ?? 'RON'
    const vendor = await addVendor(parsed.data, currency)
    await refresh(parsed.data.weddingId)
    return ok({ id: vendor.id })
  })

const deleteVendorSchema = z.object({ weddingId: z.uuid(), vendorId: z.uuid() })
export const deleteVendorAction = async (raw: unknown): Promise<ActionResult<{ deleted: true }>> =>
  withAction('vendor.delete', async () => {
    const parsed = deleteVendorSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'vendor.manage')
    if (!access.ok) return access.error
    const didDelete = await deleteVendor(parsed.data.weddingId, parsed.data.vendorId)
    if (!didDelete) return notFound()
    await refresh(parsed.data.weddingId)
    return ok({ deleted: true })
  })

export const recordPaymentAction = async (raw: unknown): Promise<ActionResult<{ id: string }>> =>
  withAction('vendor.recordPayment', async () => {
    const parsed = recordPaymentSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'vendor.manage')
    if (!access.ok) return access.error
    const belongs = await vendorBelongsToWedding(parsed.data.weddingId, parsed.data.vendorId)
    if (!belongs) return notFound()
    const currency = (await getWeddingCurrency(parsed.data.weddingId)) ?? 'RON'
    const id = await recordPayment({ ...parsed.data, currency })
    await emit('vendor.payment_recorded', {
      weddingId: parsed.data.weddingId,
      vendorId: parsed.data.vendorId,
      paymentId: id,
    })
    await refresh(parsed.data.weddingId)
    return ok({ id })
  })

const markPaidSchema = z.object({ weddingId: z.uuid(), paymentId: z.uuid(), vendorId: z.uuid() })
export const markPaymentPaidAction = async (raw: unknown): Promise<ActionResult<{ paid: true }>> =>
  withAction('vendor.markPaid', async () => {
    const parsed = markPaidSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'vendor.manage')
    if (!access.ok) return access.error
    const didMark = await markPaymentPaid(parsed.data.weddingId, parsed.data.paymentId)
    if (!didMark) return notFound()
    await emit('vendor.payment_recorded', {
      weddingId: parsed.data.weddingId,
      vendorId: parsed.data.vendorId,
      paymentId: parsed.data.paymentId,
    })
    await refresh(parsed.data.weddingId)
    return ok({ paid: true })
  })
