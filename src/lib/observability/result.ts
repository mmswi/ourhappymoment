import 'server-only'
import type { ZodError } from 'zod'

// CANONICAL ActionResult shape (identical to 00 §1.2). Types are import-type-safe for client
// components (erased); the value helpers are server-only (clients never build results).

// Per-field validation messages: field path -> array of i18n keys.
export type FieldErrors = Record<string, string[]>

export type ErrorKind = 'invalid' | 'unauthorized' | 'not_found' | 'conflict' | 'rate_limited'

export type ActionError = {
  kind: ErrorKind
  message: string // i18n key — NEVER a raw string
  fields?: FieldErrors
  retryAfterSeconds?: number
}

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ActionError }

// Map a ZodError to FieldErrors of i18n keys. Generic path->code mapping; never passes raw
// issue.message through (that is English + uncontrolled).
export const toFieldErrors = (error: ZodError): FieldErrors => {
  const fields: FieldErrors = {}
  for (const issue of error.issues) {
    const path = issue.path.length > 0 ? issue.path.join('.') : '_root'
    const i18nKey = `errors.validation.${issue.code}`
    const existing = fields[path] ?? []
    existing.push(i18nKey)
    fields[path] = existing
  }
  return fields
}

export const ok = <T>(data: T): ActionResult<T> => ({ ok: true, data })

export const invalid = (
  error: ZodError,
  message = 'errors.common.invalidInput',
): ActionResult<never> => ({
  ok: false,
  error: { kind: 'invalid', message, fields: toFieldErrors(error) },
})

export const unauthorized = (message = 'errors.common.unauthorized'): ActionResult<never> => ({
  ok: false,
  error: { kind: 'unauthorized', message },
})

export const notFound = (message = 'errors.common.notFound'): ActionResult<never> => ({
  ok: false,
  error: { kind: 'not_found', message },
})

export const conflict = (message: string): ActionResult<never> => ({
  ok: false,
  error: { kind: 'conflict', message },
})

export const rateLimited = (
  retryAfterSeconds: number,
  message = 'errors.common.rateLimited',
): ActionResult<never> => ({
  ok: false,
  error: { kind: 'rate_limited', message, retryAfterSeconds },
})
