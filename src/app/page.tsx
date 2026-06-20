import { redirect } from 'next/navigation'
import { getPrincipal } from '@/lib/auth/session'

// Root entry. Server Component, no 'use client'. Logged-in users land on their dashboard;
// everyone else lands on the login screen (which links onward to register).
// Next requires a default export for page.tsx (the single sanctioned exception).
const HomePage = async () => {
  const principal = await getPrincipal()
  const isLoggedIn = principal.type === 'user'
  redirect(isLoggedIn ? '/dashboard' : '/login')
}

export default HomePage
