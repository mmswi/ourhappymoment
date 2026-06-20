import 'server-only'
import { and, eq } from 'drizzle-orm'
import { organizationMembers } from '@/features/crm/schema/organization-members'
import { weddingMembers } from '@/features/weddings/schema/wedding-members'
import { weddings } from '@/features/weddings/schema/weddings'
import { db } from '@/lib/db/client'
import { type ActionResult, unauthorized } from '@/lib/observability/result'

// Resource-based RBAC (00 §2). Membership is the grant — NEVER the slug. The matrix is data so the
// test can loop every (capability, role) pair and the A-vs-B scoping can't silently go missing.

export type MemberRole = 'newlywed' | 'planner'

export type Principal =
  | { type: 'user'; userId: string }
  | { type: 'guest'; guestId: string; guestGroupId: string; weddingId: string; scope: string }
  | { type: 'anonymous' }

// guest: 'self' means a guest may do it for their OWN scope (and only their own wedding).
type Access = { newlywed: boolean; planner: boolean; guest: 'self' | false }

export const ACCESS = {
  'wedding.create': { newlywed: true, planner: true, guest: false },
  // wedding.view extends 00 §2: any member may load their wedding overview (read).
  'wedding.view': { newlywed: true, planner: true, guest: false },
  'wedding.edit': { newlywed: true, planner: true, guest: false },
  'wedding.publish': { newlywed: true, planner: true, guest: false },
  'wedding.delete': { newlywed: true, planner: true, guest: false },
  'member.manage': { newlywed: true, planner: true, guest: false },
  'guest.manage': { newlywed: true, planner: true, guest: false },
  'rsvp.viewAll': { newlywed: true, planner: true, guest: false },
  'rsvp.submitOwn': { newlywed: false, planner: false, guest: 'self' },
  'menu.manage': { newlywed: true, planner: true, guest: false },
  'menu.chooseOwn': { newlywed: false, planner: false, guest: 'self' },
  'table.manage': { newlywed: true, planner: true, guest: false },
  'vendor.manage': { newlywed: true, planner: true, guest: false },
  'vendor.viewFinancials': { newlywed: true, planner: true, guest: false },
  'accommodation.manage': { newlywed: true, planner: true, guest: false },
  'accommodation.viewOwn': { newlywed: false, planner: false, guest: 'self' },
  'timeline.manage': { newlywed: true, planner: true, guest: false },
  'timeline.viewPublic': { newlywed: true, planner: true, guest: 'self' },
  'budget.manage': { newlywed: true, planner: true, guest: false },
  'gallery.moderate': { newlywed: true, planner: true, guest: false },
  'gallery.upload': { newlywed: true, planner: true, guest: 'self' },
  'gallery.viewFeed': { newlywed: true, planner: true, guest: 'self' },
  'registry.manage': { newlywed: true, planner: true, guest: false },
  'registry.contribute': { newlywed: false, planner: false, guest: 'self' },
  'analytics.view': { newlywed: true, planner: true, guest: false },
  'ai.use': { newlywed: true, planner: true, guest: false },
  'venue.save': { newlywed: true, planner: true, guest: false },
  // crm.* are org-scoped (planner pro tier). authorize() here gives the role gate; 32 adds the
  // org-membership check. TODO(review): crm capabilities authorized against organization_members in 32.
  'crm.clients': { newlywed: false, planner: true, guest: false },
  'crm.tasks': { newlywed: false, planner: true, guest: false },
  'crm.team': { newlywed: false, planner: true, guest: false },
  'crm.revenue': { newlywed: false, planner: true, guest: false },
} satisfies Record<string, Access>

export type Capability = keyof typeof ACCESS

export type AuthzResult = { ok: true } | { ok: false; error: ActionResult<never> }

const deny = (): AuthzResult => ({ ok: false, error: unauthorized() })
const allow = (): AuthzResult => ({ ok: true })

// Capabilities with no existing wedding to be a member of (only need an authenticated user).
const membershipFreeCapabilities = new Set<Capability>(['wedding.create'])

const getMemberRole = async (userId: string, weddingId: string): Promise<MemberRole | null> => {
  const rows = await db
    .select({ role: weddingMembers.role })
    .from(weddingMembers)
    .where(and(eq(weddingMembers.userId, userId), eq(weddingMembers.weddingId, weddingId)))
    .limit(1)
  return rows[0]?.role ?? null
}

// 32 composition: an org member manages every wedding linked to their org, with no wedding_members
// row. A wedding with NULL organization_id, or one in another org, joins to nothing → denied.
const isOrgMemberOfWedding = async (userId: string, weddingId: string): Promise<boolean> => {
  const rows = await db
    .select({ id: organizationMembers.id })
    .from(weddings)
    .innerJoin(organizationMembers, eq(organizationMembers.organizationId, weddings.organizationId))
    .where(and(eq(weddings.id, weddingId), eq(organizationMembers.userId, userId)))
    .limit(1)
  return rows.length > 0
}

export type OrgRole = 'owner' | 'member'

const getOrgRole = async (userId: string, organizationId: string): Promise<OrgRole | null> => {
  const rows = await db
    .select({ role: organizationMembers.orgRole })
    .from(organizationMembers)
    .where(
      and(
        eq(organizationMembers.userId, userId),
        eq(organizationMembers.organizationId, organizationId),
      ),
    )
    .limit(1)
  return rows[0]?.role ?? null
}

export type AuthorizeOrgResult =
  | { ok: true; orgRole: OrgRole }
  | { ok: false; error: ActionResult<never> }

// Org-level chokepoint (32 crux). crm.* are planner-tier; the actual grant is org membership. The
// organizationId is resolved from the principal's membership by the caller, never trusted from a URL.
export const authorizeOrg = async ({
  principal,
  organizationId,
  capability,
}: {
  principal: Principal
  organizationId: string
  capability: Capability
}): Promise<AuthorizeOrgResult> => {
  if (principal.type !== 'user') return { ok: false, error: unauthorized() }
  if (!ACCESS[capability].planner) return { ok: false, error: unauthorized() }
  const orgRole = await getOrgRole(principal.userId, organizationId)
  if (orgRole === null) return { ok: false, error: unauthorized() }
  return { ok: true, orgRole }
}

type AuthorizeInput = {
  principal: Principal
  weddingId: string
  capability: Capability
}

export const authorize = async ({
  principal,
  weddingId,
  capability,
}: AuthorizeInput): Promise<AuthzResult> => {
  const access = ACCESS[capability]

  if (membershipFreeCapabilities.has(capability)) {
    return principal.type === 'user' ? allow() : deny()
  }

  if (principal.type === 'anonymous') return deny()

  if (principal.type === 'guest') {
    const guestCapabilityAllowed = access.guest === 'self'
    const isSameWedding = principal.weddingId === weddingId
    return guestCapabilityAllowed && isSameWedding ? allow() : deny()
  }

  // user: membership for THIS weddingId is the grant. A member of wedding A acting on wedding B
  // returns null here → denied (the core tenancy guarantee). 32: if no direct membership, an org
  // member of the wedding's organization manages it as a planner (composition rule).
  let role = await getMemberRole(principal.userId, weddingId)
  if (role === null && (await isOrgMemberOfWedding(principal.userId, weddingId))) {
    role = 'planner'
  }
  if (role === null) return deny()
  const roleAllowed = role === 'newlywed' ? access.newlywed : access.planner
  return roleAllowed ? allow() : deny()
}
