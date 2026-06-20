// Thrown internal errors (the UNEXPECTED path only). Their `context` is for the LOG, never
// serialized to a client (the boundary returns a generic failure). Expected outcomes use the
// result helpers instead and never throw.

export class AppError extends Error {
  readonly context: Record<string, unknown>

  constructor(message: string, context: Record<string, unknown> = {}) {
    super(message)
    this.name = new.target.name
    this.context = context
  }
}

// Wraps a Drizzle/PG failure; the original is kept in context, never re-thrown raw to a client.
export class DatabaseError extends AppError {}

// Email/WhatsApp/storage/AI provider failures (worker-only); provider name + status in context.
export class ExternalServiceError extends AppError {}

// Bad/missing env or misconfiguration — fail fast at startup.
export class ConfigError extends AppError {}
