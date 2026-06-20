import 'server-only'
import { redirect } from 'next/navigation'
import { getPrincipal } from '@/lib/auth/session'

// Guard for protected (app) pages: resolves the principal server-side, redirects anonymous/guest
// to login, and returns the user id for the loader. Never trust the URL — this is the gate.
export const requireUser = async (): Promise<string> => {
  const principal = await getPrincipal()
  if (principal.type !== 'user') redirect('/login')
  return principal.userId
}
