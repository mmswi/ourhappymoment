import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

// Sectioning wrapper (card elevation token). Heading-led; no interactivity of its own. SERVER.
export const Card = ({ className, children }: { className?: string; children: ReactNode }) => (
  <section className={cn('rounded-lg border border-border bg-surface p-lg shadow-card', className)}>
    {children}
  </section>
)

export const CardTitle = ({ children }: { children: ReactNode }) => (
  <h2 className="mb-md text-lg font-semibold text-foreground">{children}</h2>
)
