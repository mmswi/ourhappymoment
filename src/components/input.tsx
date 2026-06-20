import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

// Native controls with NO built-in label — always rendered through <Field>, which supplies
// id + aria-describedby + aria-invalid. SERVER components.
const baseControl =
  'w-full rounded-md border border-border bg-surface px-md py-sm text-sm text-foreground placeholder:text-muted aria-[invalid]:border-danger'

export const Input = ({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) => (
  <input className={cn(baseControl, className)} {...rest} />
)

export const Textarea = ({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea className={cn(baseControl, 'min-h-24', className)} {...rest} />
)

export const Select = ({
  className,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select className={cn(baseControl, className)} {...rest}>
    {children}
  </select>
)
