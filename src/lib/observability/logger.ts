// Minimal structured logger. TODO(review): 13-observability-and-errors formalizes this
// (levels, redaction, transport). Keep the interface stable so callers don't change.
type LogFields = Record<string, unknown>

const emit = (level: 'info' | 'warn' | 'error', message: string, fields?: LogFields) => {
  const line = { level, message, ...fields, at: new Date().toISOString() }
  const serialized = JSON.stringify(line)
  if (level === 'error') console.error(serialized)
  else if (level === 'warn') console.warn(serialized)
  else console.log(serialized)
}

export const logger = {
  info: (message: string, fields?: LogFields) => emit('info', message, fields),
  warn: (message: string, fields?: LogFields) => emit('warn', message, fields),
  error: (message: string, fields?: LogFields) => emit('error', message, fields),
}
