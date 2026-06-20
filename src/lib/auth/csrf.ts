import 'server-only'
import { headers } from 'next/headers'

// Next 15 Server Actions are POST-only and same-origin enforced by the framework (Origin/Host),
// configured via serverActions.allowedOrigins in next.config. This helper is the explicit
// origin check for MUTATING route handlers (app/api/*) that act on cookie auth.
// TODO(review): add a double-submit token as belt-and-suspenders if a future flow needs it.

export const isSameOrigin = async (): Promise<boolean> => {
  const store = await headers()
  const origin = store.get('origin')
  const host = store.get('host')
  // Same-origin navigations/GETs may omit Origin; mutations carry it. No Origin → treat as same-site.
  if (!origin) return true
  try {
    return new URL(origin).host === host
  } catch {
    return false
  }
}

export const assertSameOrigin = async (): Promise<void> => {
  const sameOrigin = await isSameOrigin()
  if (!sameOrigin) throw new Error('csrf: origin mismatch')
}
