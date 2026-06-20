import 'server-only'
import { and, asc, eq } from 'drizzle-orm'
import { type RevenueTotals, summarizeRevenue } from '@/features/crm/domain/revenue-math'
import { crmClients } from '@/features/crm/schema/crm-clients'
import { crmTasks } from '@/features/crm/schema/crm-tasks'
import { orgVendorDirectory } from '@/features/crm/schema/org-vendor-directory'
import { organizationMembers } from '@/features/crm/schema/organization-members'
import { organizations } from '@/features/crm/schema/organizations'
import { db } from '@/lib/db/client'

export type OrganizationRow = typeof organizations.$inferSelect
export type ClientRow = typeof crmClients.$inferSelect
export type TaskRow = typeof crmTasks.$inferSelect
export type OrgVendorRow = typeof orgVendorDirectory.$inferSelect

// The org the user belongs to (MVP: a user is in one org). Drives the /crm tier gate.
export const getMyOrganization = async (userId: string): Promise<OrganizationRow | null> => {
  const rows = await db
    .select({ org: organizations })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .where(eq(organizationMembers.userId, userId))
    .limit(1)
  return rows[0]?.org ?? null
}

export const listClients = (organizationId: string): Promise<ClientRow[]> =>
  db
    .select()
    .from(crmClients)
    .where(eq(crmClients.organizationId, organizationId))
    .orderBy(asc(crmClients.displayName))

export const listTasks = (organizationId: string): Promise<TaskRow[]> =>
  db
    .select()
    .from(crmTasks)
    .where(eq(crmTasks.organizationId, organizationId))
    .orderBy(asc(crmTasks.dueDate))

export const listOrgVendors = (organizationId: string): Promise<OrgVendorRow[]> =>
  db
    .select()
    .from(orgVendorDirectory)
    .where(eq(orgVendorDirectory.organizationId, organizationId))
    .orderBy(asc(orgVendorDirectory.name))

export const getRevenueOverview = async (
  organizationId: string,
  currency = 'RON',
): Promise<RevenueTotals> => {
  const clients = await db
    .select({
      contractValueMinor: crmClients.contractValueMinor,
      collectedMinor: crmClients.collectedMinor,
      currency: crmClients.currency,
    })
    .from(crmClients)
    .where(eq(crmClients.organizationId, organizationId))
  return summarizeRevenue(clients, currency)
}

export const clientBelongsToOrg = async (
  organizationId: string,
  clientId: string,
): Promise<boolean> => {
  const rows = await db
    .select({ id: crmClients.id })
    .from(crmClients)
    .where(and(eq(crmClients.id, clientId), eq(crmClients.organizationId, organizationId)))
    .limit(1)
  return rows.length > 0
}

export const orgVendorById = async (
  organizationId: string,
  orgVendorId: string,
): Promise<OrgVendorRow | null> => {
  const rows = await db
    .select()
    .from(orgVendorDirectory)
    .where(
      and(
        eq(orgVendorDirectory.id, orgVendorId),
        eq(orgVendorDirectory.organizationId, organizationId),
      ),
    )
    .limit(1)
  return rows[0] ?? null
}
