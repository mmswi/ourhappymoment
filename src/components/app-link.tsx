import Link from 'next/link'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'

// Wraps next/link → real <a>. External links get rel; the current nav item gets aria-current.
type AppLinkProps = ComponentProps<typeof Link> & {
  isExternal?: boolean
  isCurrent?: boolean
}

export const AppLink = ({
  isExternal = false,
  isCurrent = false,
  className,
  children,
  ...rest
}: AppLinkProps) => (
  <Link
    className={cn('text-accent underline-offset-2 hover:underline', className)}
    aria-current={isCurrent ? 'page' : undefined}
    {...(isExternal ? { rel: 'noopener noreferrer', target: '_blank' } : {})}
    {...rest}
  >
    {children}
  </Link>
)
