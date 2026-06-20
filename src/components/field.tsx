import type { ReactNode } from 'react'

// Field: <label> + control + optional hint/error, wiring aria-describedby → hint+error ids and
// aria-invalid when an error is present. SERVER component (no hooks). Displays an already-localized
// error string; it owns NO validation. Caller supplies a stable `id` (the field name).
type FieldAriaProps = {
  id: string
  'aria-describedby'?: string
  'aria-invalid'?: true
}

type FieldProps = {
  id: string
  label: string
  children: (ariaProps: FieldAriaProps) => ReactNode
  hint?: string
  error?: string
  isRequired?: boolean
}

export const Field = ({ id, label, children, hint, error, isRequired = false }: FieldProps) => {
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const hasError = Boolean(error)
  const describedBy =
    [hint ? hintId : null, hasError ? errorId : null].filter(Boolean).join(' ') || undefined

  return (
    <div className="flex flex-col gap-xs">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
        {isRequired ? <span aria-hidden="true"> *</span> : null}
      </label>
      {children({
        id,
        'aria-describedby': describedBy,
        ...(hasError ? { 'aria-invalid': true } : {}),
      })}
      {hint ? (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {hasError ? (
        <p id={errorId} role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  )
}
