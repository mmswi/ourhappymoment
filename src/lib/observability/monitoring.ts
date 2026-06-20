// Error-tracking + metrics behind interfaces with no-op defaults (vendor TBD — D-obs). A Sentry/
// OTel adapter can be wired later without touching features. Adapters must scrub the same fields
// the logger redacts before sending anywhere.

export type ErrorTracker = {
  captureException: (error: unknown, context?: Record<string, unknown>) => void
}

export type Metrics = {
  timing: (name: string, ms: number, tags?: Record<string, string>) => void
  increment: (name: string, tags?: Record<string, string>) => void
  gauge: (name: string, value: number, tags?: Record<string, string>) => void
}

export const errorTracker: ErrorTracker = {
  captureException: () => {},
}

export const metrics: Metrics = {
  timing: () => {},
  increment: () => {},
  gauge: () => {},
}
