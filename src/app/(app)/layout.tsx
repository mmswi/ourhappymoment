import type { ReactNode } from 'react'

// Authenticated app shell container. Individual protected pages call requireUser() to gate access
// (login/register live here too and stay public). TODO(14): richer nav + active-wedding context.
const AppLayout = ({ children }: { children: ReactNode }) => (
  <div className="min-h-screen bg-surface-muted">{children}</div>
)

export default AppLayout
