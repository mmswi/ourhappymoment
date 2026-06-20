'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import {
  completeTask,
  copyOrgVendorToWedding,
  createClient,
  createOrganization,
  createTask,
  linkWeddingToOrganization,
  recordCollected,
} from '@/features/crm/server/mutations'
import { clientBelongsToOrg } from '@/features/crm/server/queries'
import {
  copyVendorToWeddingSchema,
  createOrganizationSchema,
  crmClientSchema,
  crmTaskSchema,
  linkWeddingSchema,
  recordCollectedSchema,
} from '@/features/crm/validation'
import { getWeddingCurrency } from '@/features/weddings/server/queries'
import { authorizeMember, authorizeOrgMember } from '@/lib/auth/access'
import { getPrincipal } from '@/lib/auth/session'
import { emit } from '@/lib/events/emit'
import { withAction } from '@/lib/observability/action-wrapper'
import { type ActionResult, invalid, notFound, ok, unauthorized } from '@/lib/observability/result'

const refresh = (): void => revalidatePath('/crm')

export const createOrganizationAction = async (
  raw: unknown,
): Promise<ActionResult<{ organizationId: string }>> =>
  withAction('crm.createOrg', async () => {
    const parsed = createOrganizationSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const principal = await getPrincipal()
    if (principal.type !== 'user') return unauthorized()
    const organizationId = await createOrganization(parsed.data.name, principal.userId)
    await emit('org.created', { organizationId, ownerUserId: principal.userId })
    refresh()
    return ok({ organizationId })
  })

export const createClientAction = async (raw: unknown): Promise<ActionResult<{ id: string }>> =>
  withAction('crm.createClient', async () => {
    const parsed = crmClientSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeOrgMember(parsed.data.organizationId, 'crm.clients')
    if (!access.ok) return access.error
    const id = await createClient(parsed.data)
    await emit('crm.client_created', { organizationId: parsed.data.organizationId, clientId: id })
    refresh()
    return ok({ id })
  })

export const createTaskAction = async (raw: unknown): Promise<ActionResult<{ id: string }>> =>
  withAction('crm.createTask', async () => {
    const parsed = crmTaskSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeOrgMember(parsed.data.organizationId, 'crm.tasks')
    if (!access.ok) return access.error
    const id = await createTask(parsed.data)
    await emit('crm.task_created', { organizationId: parsed.data.organizationId, taskId: id })
    refresh()
    return ok({ id })
  })

const completeTaskSchema = z.object({ organizationId: z.uuid(), taskId: z.uuid() })
export const completeTaskAction = async (raw: unknown): Promise<ActionResult<{ done: true }>> =>
  withAction('crm.completeTask', async () => {
    const parsed = completeTaskSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeOrgMember(parsed.data.organizationId, 'crm.tasks')
    if (!access.ok) return access.error
    const didComplete = await completeTask(parsed.data.organizationId, parsed.data.taskId)
    if (!didComplete) return notFound()
    await emit('crm.task_updated', {
      organizationId: parsed.data.organizationId,
      taskId: parsed.data.taskId,
    })
    refresh()
    return ok({ done: true })
  })

// Revenue writes are OWNER-only (32 §security).
export const recordCollectedAction = async (
  raw: unknown,
): Promise<ActionResult<{ recorded: true }>> =>
  withAction('crm.recordCollected', async () => {
    const parsed = recordCollectedSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeOrgMember(parsed.data.organizationId, 'crm.revenue')
    if (!access.ok) return access.error
    if (access.orgRole !== 'owner') return unauthorized()
    const belongs = await clientBelongsToOrg(parsed.data.organizationId, parsed.data.clientId)
    if (!belongs) return notFound()
    const didRecord = await recordCollected(
      parsed.data.organizationId,
      parsed.data.clientId,
      parsed.data.amountMinor,
    )
    if (!didRecord) return notFound()
    await emit('crm.revenue_recorded', {
      organizationId: parsed.data.organizationId,
      amountMinor: parsed.data.amountMinor,
    })
    refresh()
    return ok({ recorded: true })
  })

// Wedding-touching: org membership AND wedding-level authorize (the wedding must be one the user can
// already edit — i.e. a direct member, since it isn't linked yet).
export const linkWeddingAction = async (raw: unknown): Promise<ActionResult<{ linked: true }>> =>
  withAction('crm.linkWedding', async () => {
    const parsed = linkWeddingSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const orgAccess = await authorizeOrgMember(parsed.data.organizationId, 'crm.clients')
    if (!orgAccess.ok) return orgAccess.error
    const weddingAccess = await authorizeMember(parsed.data.weddingId, 'wedding.edit')
    if (!weddingAccess.ok) return weddingAccess.error
    await linkWeddingToOrganization(parsed.data.organizationId, parsed.data.weddingId)
    await emit('crm.wedding_linked', {
      organizationId: parsed.data.organizationId,
      weddingId: parsed.data.weddingId,
    })
    refresh()
    return ok({ linked: true })
  })

export const copyOrgVendorAction = async (
  raw: unknown,
): Promise<ActionResult<{ vendorId: string }>> =>
  withAction('crm.copyVendor', async () => {
    const parsed = copyVendorToWeddingSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const orgAccess = await authorizeOrgMember(parsed.data.organizationId, 'crm.clients')
    if (!orgAccess.ok) return orgAccess.error
    const weddingAccess = await authorizeMember(parsed.data.weddingId, 'vendor.manage')
    if (!weddingAccess.ok) return weddingAccess.error
    const currency = (await getWeddingCurrency(parsed.data.weddingId)) ?? 'RON'
    const vendorId = await copyOrgVendorToWedding(
      parsed.data.organizationId,
      parsed.data.orgVendorId,
      parsed.data.weddingId,
      currency,
    )
    if (!vendorId) return notFound()
    await emit('crm.vendor_copied', {
      organizationId: parsed.data.organizationId,
      weddingId: parsed.data.weddingId,
      vendorId,
    })
    refresh()
    return ok({ vendorId })
  })
