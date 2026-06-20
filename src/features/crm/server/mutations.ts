import 'server-only'
import { and, eq, sql } from 'drizzle-orm'
import { crmClients } from '@/features/crm/schema/crm-clients'
import { crmTasks } from '@/features/crm/schema/crm-tasks'
import { organizationMembers } from '@/features/crm/schema/organization-members'
import { organizations } from '@/features/crm/schema/organizations'
import { orgVendorById } from '@/features/crm/server/queries'
import { vendors } from '@/features/vendors/schema/vendors'
import { weddings } from '@/features/weddings/schema/weddings'
import { db, withTransaction } from '@/lib/db/client'

// Create the org AND the owner membership atomically.
export const createOrganization = async (name: string, ownerUserId: string): Promise<string> =>
  withTransaction(async (tx) => {
    const rows = await tx
      .insert(organizations)
      .values({ name, ownerUserId })
      .returning({ id: organizations.id })
    const id = rows[0]?.id
    if (!id) throw new Error('createOrganization: insert returned no row')
    await tx
      .insert(organizationMembers)
      .values({ organizationId: id, userId: ownerUserId, orgRole: 'owner' })
    return id
  })

export const addOrgMember = async (
  organizationId: string,
  userId: string,
  invitedBy: string,
): Promise<void> => {
  await db
    .insert(organizationMembers)
    .values({ organizationId, userId, orgRole: 'member', invitedBy })
    .onConflictDoNothing({
      target: [organizationMembers.organizationId, organizationMembers.userId],
    })
}

type CreateClientInput = {
  organizationId: string
  displayName: string
  contactName?: string
  contactEmail?: string
  weddingId?: string
  status: 'lead' | 'active' | 'closed'
  contractValueMinor: number
}
export const createClient = async (input: CreateClientInput): Promise<string> => {
  const rows = await db
    .insert(crmClients)
    .values({ ...input, weddingId: input.weddingId ?? null })
    .returning({ id: crmClients.id })
  const id = rows[0]?.id
  if (!id) throw new Error('createClient: insert returned no row')
  return id
}

type CreateTaskInput = {
  organizationId: string
  title: string
  description?: string
  dueDate?: string
  clientId?: string
  weddingId?: string
}
export const createTask = async (input: CreateTaskInput): Promise<string> => {
  const rows = await db
    .insert(crmTasks)
    .values({
      organizationId: input.organizationId,
      title: input.title,
      description: input.description ?? null,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      clientId: input.clientId ?? null,
      weddingId: input.weddingId ?? null,
    })
    .returning({ id: crmTasks.id })
  const id = rows[0]?.id
  if (!id) throw new Error('createTask: insert returned no row')
  return id
}

export const completeTask = async (organizationId: string, taskId: string): Promise<boolean> => {
  const result = await db
    .update(crmTasks)
    .set({ status: 'done', updatedAt: new Date() })
    .where(and(eq(crmTasks.id, taskId), eq(crmTasks.organizationId, organizationId)))
    .returning({ id: crmTasks.id })
  return result.length > 0
}

// Increment a client's collected revenue (a recorded payment). Agency totals are recomputed from
// clients (summarizeRevenue) so the aggregate stays a recompute-from-source value.
export const recordCollected = async (
  organizationId: string,
  clientId: string,
  amountMinor: number,
): Promise<boolean> => {
  const result = await db
    .update(crmClients)
    .set({
      collectedMinor: sql`${crmClients.collectedMinor} + ${amountMinor}`,
      updatedAt: new Date(),
    })
    .where(and(eq(crmClients.id, clientId), eq(crmClients.organizationId, organizationId)))
    .returning({ id: crmClients.id })
  return result.length > 0
}

// Link a wedding to the org. No member row fan-out — access composes via authorize() (32 crux).
export const linkWeddingToOrganization = async (
  organizationId: string,
  weddingId: string,
): Promise<void> => {
  await db
    .update(weddings)
    .set({ organizationId, updatedAt: new Date() })
    .where(eq(weddings.id, weddingId))
}

// Copy a directory vendor into a wedding's vendors (21). Template stays intact.
export const copyOrgVendorToWedding = async (
  organizationId: string,
  orgVendorId: string,
  weddingId: string,
  currency: string,
): Promise<string | null> => {
  const template = await orgVendorById(organizationId, orgVendorId)
  if (!template) return null
  const rows = await db
    .insert(vendors)
    .values({
      weddingId,
      category: template.category,
      name: template.name,
      contactPerson: template.contactPerson,
      phone: template.phone,
      email: template.email,
      website: template.website,
      contractValueMinor: template.defaultContractValueMinor ?? 0,
      currency,
      notes: template.notes,
    })
    .returning({ id: vendors.id })
  return rows[0]?.id ?? null
}
