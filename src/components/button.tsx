import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

// Native <button>; `type` is explicit. `isBusy` uses aria-disabled (focusable, announced) rather
// than the `disabled` attr so loading state stays accessible. Never color-only. SERVER component.
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  isBusy?: boolean
}

const VARIANTS: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary: 'bg-accent text-accent-foreground hover:opacity-90',
  secondary: 'bg-surface-muted text-foreground border border-border hover:bg-border/40',
  ghost: 'bg-transparent text-foreground hover:bg-surface-muted',
  danger: 'bg-danger text-accent-foreground hover:opacity-90',
}

export const Button = ({
  variant = 'primary',
  isBusy = false,
  type = 'button',
  className,
  children,
  ...rest
}: ButtonProps) => (
  <button
    type={type}
    aria-disabled={isBusy || undefined}
    aria-busy={isBusy || undefined}
    className={cn(
      'inline-flex items-center justify-center gap-sm rounded-md px-md py-sm text-sm font-medium',
      'transition-opacity disabled:opacity-50 disabled:cursor-not-allowed',
      VARIANTS[variant],
      className,
    )}
    {...rest}
  >
    {children}
  </button>
)
