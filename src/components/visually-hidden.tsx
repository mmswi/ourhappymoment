import type { ReactNode } from 'react'

// SR-only text (labels, status words behind icons). Visually hidden, still in the a11y tree.
export const VisuallyHidden = ({ children }: { children: ReactNode }) => (
  <span className="sr-only">{children}</span>
)
