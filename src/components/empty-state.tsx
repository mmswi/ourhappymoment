import type { ReactNode } from 'react'

// Meaningful empty-list messaging (not a blank region). Heading + description + optional action.
export const EmptyState = ({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: ReactNode
}) => (
  <div className="flex flex-col items-center gap-sm rounded-lg border border-dashed border-border p-xl text-center">
    <h3 className="text-base font-semibold text-foreground">{title}</h3>
    {description ? <p className="max-w-md text-sm text-muted">{description}</p> : null}
    {action ? <div className="mt-sm">{action}</div> : null}
  </div>
)
