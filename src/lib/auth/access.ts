import 'server-only'
import {
  type AuthorizeOrgResult,
  type AuthzResult,
  authorize,
  authorizeOrg,
  type Capability,
} from '@/lib/auth/rbac'
import { getPrincipal } from '@/lib/auth/session'
import { unauthorized } from '@/lib/observability/result'

// Org-scoped action wrapper (32): resolve the principal, then authorize against organization
// membership (returns the org role so callers can enforce owner-only writes).
export const authorizeOrgMember = async (
  organizationId: string,
  capability: Capability,
): Promise<AuthorizeOrgResult> => {
  const principal = await getPrincipal()
  if (principal.type !== 'user') return { ok: false, error: unauthorized() }
  return authorizeOrg({ principal, organizationId, capability })
}

// Convenience wrappers for the action pipeline (00 §1.1): resolve the principal server-side, then
// authorize. Feature code calls these so it can't forget to resolve the principal first.

export const authorizeMember = async (
  weddingId: string,
  capability: Capability,
): Promise<AuthzResult> => {
  const principal = await getPrincipal()
  if (principal.type !== 'user') return { ok: false, error: unauthorized() }
  return authorize({ principal, weddingId, capability })
}

type GuestAuthzResult =
  | { ok: true; weddingId: string; guestId: string; guestGroupId: string }
  | { ok: false; error: ReturnType<typeof unauthorized> }

// For guest-scoped actions: confirms a guest session AND that its wedding matches the capability.
export const authorizeGuest = async (capability: Capability): Promise<GuestAuthzResult> => {
  const principal = await getPrincipal()
  if (principal.type !== 'guest') return { ok: false, error: unauthorized() }
  const result = await authorize({ principal, weddingId: principal.weddingId, capability })
  if (!result.ok) return { ok: false, error: result.error }
  return {
    ok: true,
    weddingId: principal.weddingId,
    guestId: principal.guestId,
    guestGroupId: principal.guestGroupId,
  }
}

// Run fn only after resolving the principal + authorizing as a member (the scoping wrapper feature
// loaders/actions use so the RBAC check can't be forgotten — see 08).
export const withWeddingAccess = async <T>(
  { weddingId, capability }: { weddingId: string; capability: Capability },
  fn: () => Promise<T>,
): Promise<{ ok: true; data: T } | { ok: false; error: ReturnType<typeof unauthorized> }> => {
  const access = await authorizeMember(weddingId, capability)
  if (!access.ok) return { ok: false, error: access.error }
  return { ok: true, data: await fn() }
}
