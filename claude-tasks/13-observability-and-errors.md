# 13 — Observability & Errors

> Goal: the **error taxonomy, result types, logging, and monitoring** conventions every feature
> uses. Expected outcomes are typed and **returned** to the UI; unexpected errors are thrown,
> **logged with context**, and surfaced as a **generic** failure — no stack trace, SQL, or
> third-party error ever reaches a client or guest. This file is the **canonical home** of the
> `ActionResult<T>` type and result helpers that `00 §1.2` points to.

## Status & dependencies
- Phase 1 (foundation). Depends on: `02` (env), `04` (rate limiter feeds `rateLimited`), `05`/`06`
  (worker + event handlers wire the job logger). Co-read with `00 §1.1`/`§1.2` (the action pipeline
  and result shape).
- Blocks: **every** feature — actions return `ActionResult<T>`; routes/handlers log through here;
  no feature ships its own error/logging convention.
- Decisions to confirm that still gate this file: error-tracking + metrics **vendor** (D-obs, open)
  — built here only as an **interface** with a no-op default; nothing else open. All four product
  vendors (D2–D5) are irrelevant here.

## Golden rules in focus
- **Distinguish expected from unexpected.** Validation failure / not found / unauthorized / conflict
  / rate-limited are **expected** → typed, returned. Everything else is **unexpected** → thrown,
  logged, generic to the client (CLAUDE.md *Error handling*).
- **Never leak internal detail.** No stack trace, SQL, or third-party error in any response, log
  line sent to the client, or `message` field (CLAUDE.md *Security*).
- **No hard-coded user-facing strings.** Every `message` is an **i18n key** (`11-i18n.md`), never a
  raw sentence.
- **Handlers never throw back to a request.** Worker handlers log and rely on queue retries/backoff
  (`05`/`06`); they do not surface to web at all.

## What to build

### 1. Result types & helpers (`lib/observability/result.ts`) — CANONICAL
The shared shape, **identical to `00 §1.2`** (this is its home; 00 references it):

```ts
import 'server-only'

// Per-field validation messages: field path -> array of i18n keys.
export type FieldErrors = Record<string, string[]>

export type ErrorKind = 'invalid' | 'unauthorized' | 'not_found' | 'conflict' | 'rate_limited'

export type ActionError = {
  kind: ErrorKind
  message: string          // i18n key (e.g. 'errors.rsvp.alreadyResponded') — NEVER a raw string
  fields?: FieldErrors     // present for 'invalid'; field -> i18n keys
  retryAfterSeconds?: number // present for 'rate_limited'
}

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ActionError }
```

Constructors — the **only** way to build a result (so every action returns the same shape):

```ts
export const ok = <T>(data: T): ActionResult<T> => ({ ok: true, data })

// invalid() takes a ZodError and maps it to FieldErrors of i18n keys (never raw .message strings).
export const invalid = (error: ZodError, message = 'errors.common.invalidInput'): ActionResult<never> =>
  ({ ok: false, error: { kind: 'invalid', message, fields: toFieldErrors(error) } })

export const unauthorized = (message = 'errors.common.unauthorized'): ActionResult<never> =>
  ({ ok: false, error: { kind: 'unauthorized', message } })

export const notFound = (message = 'errors.common.notFound'): ActionResult<never> =>
  ({ ok: false, error: { kind: 'not_found', message } })

export const conflict = (message: string): ActionResult<never> =>
  ({ ok: false, error: { kind: 'conflict', message } })

export const rateLimited = (retryAfterSeconds: number, message = 'errors.common.rateLimited'): ActionResult<never> =>
  ({ ok: false, error: { kind: 'rate_limited', message, retryAfterSeconds } })
```

- `toFieldErrors(zodError)` flattens issues to `{ 'guests.0.email': ['errors.guest.invalidEmail'] }`
  — **map Zod codes/paths to i18n keys**; do not pass `issue.message` through (it is English + raw).
- `kind` values are **frozen** — they match `00 §1.2` exactly and the `error.tsx` switch (§5).

### 2. Error taxonomy (`lib/observability/errors.ts`)
Two families. **Expected** outcomes never throw — actions construct them with the helpers above.
**Unexpected** errors throw and are caught at the boundary (§5), logged (§3), and returned as a
generic `{ kind: 'invalid' /* or a 500 in routes */ }`-equivalent the client can't introspect.

```ts
// Base for all *thrown* internal errors. Carries structured context for the LOG, never the client.
export class AppError extends Error {
  readonly context: Record<string, unknown>   // logged, never serialized to a response
  constructor(message: string, context: Record<string, unknown> = {}) {
    super(message)
    this.name = new.target.name
    this.context = context
  }
}

// A handful of named subclasses so logs/metrics can classify failures:
export class DatabaseError extends AppError {}    // wraps a Drizzle/PG failure; original kept in context, never re-thrown raw
export class ExternalServiceError extends AppError {} // email/WhatsApp/storage/AI; worker-only; provider name in context
export class ConfigError extends AppError {}      // bad/missing env, misconfiguration — fail fast at startup
```

Mapping table the boundary uses:

| Situation | Family | Surfaced to client as |
|---|---|---|
| Zod parse fails | expected | `invalid(...)` + `FieldErrors` |
| RBAC denies / no membership | expected | `unauthorized()` |
| Resource missing for this `weddingId` | expected | `notFound()` |
| Unique/state-machine violation (e.g. RSVP already final) | expected | `conflict('errors.…')` |
| Rate limit hit (`04`) | expected | `rateLimited(retryAfter)` |
| DB down, bug, unhandled throw, provider error | **unexpected** | **generic failure** — `error.tsx` (UI) or `{ message: 'errors.common.unexpected' }`; **no detail** |

> Expected ≠ thrown. The helpers (§1) cover all five expected `kind`s; `AppError` subclasses are for
> the **unexpected** path only.

### 3. Structured logging (`lib/observability/logger.ts`)
- **pino** (JSON, one object per line). One base logger; request/job scope via `logger.child(...)`.
- **Redaction is mandatory** and configured on the logger (`pino` `redact`), so secrets can't leak
  even if a field is logged by accident. Redact at minimum:
  `password`, `passwordHash`, `token`, `tokenHash`, `magicLink`, `authorization`, `cookie`,
  `*.secret`, `*.apiKey`, provider keys. **Never** log magic-link tokens, session ids (log a hash or
  prefix if needed), provider secrets, or full guest PII (emails/phones → masked).
- **One log line per request and per job**, at completion, with **outcome + duration**:

```ts
// web: a request/action logger child (set once per request, e.g. in middleware / action wrapper)
const reqLog = logger.child({
  requestId, principalId, principalType, weddingId, route, method,
})
reqLog.info({ outcome, kind, durationMs }, 'request.completed') // outcome: 'ok' | 'expected' | 'error'

// worker: a job logger child (set once per job in the 05 per-job wrapper)
const jobLog = logger.child({ queue, jobName, jobId, attempt })
jobLog.info({ outcome, durationMs }, 'job.completed')
```

- Context keys are **stable** (above) so logs are queryable. `principalId`/`weddingId` come from the
  resolved server-side principal (`07`), never from the URL.
- **Expected** outcomes log at `info`/`warn` (with `kind`), not `error` — they are normal. Only
  **unexpected** throws log at `error` with the `AppError.context` and stack (server-side log only).

### 4. Server Actions: return vs throw; web boundary
- Actions follow `00 §1.1`: **return** an `ActionResult<T>` for every expected branch (the five
  `kind`s). They do **not** throw for expected outcomes.
- A thin wrapper (`withAction`) runs the action inside `try/catch`: it lets `ActionResult` through,
  and on an **unhandled throw** it logs (§3, `error`) and returns a generic
  `{ ok: false, error: { kind: 'invalid' /* generic */, message: 'errors.common.unexpected' } }` —
  shape only, **no internal detail**. (Truly fatal/unknown route errors fall through to `error.tsx`.)
- UI renders by `kind`: field errors inline (`fields`, announced via `aria-live` per `12`), top-level
  errors as a message resolved from the i18n key. The client receives **only** `kind` + i18n key
  (+ `fields`/`retryAfterSeconds`) — never a stack, SQL, or provider string.

### 5. Next.js error boundaries (`app/`)
- **`app/error.tsx`** (+ per-segment `error.tsx` where useful): client component; catches render/throw
  in that subtree, shows a localized generic message + retry. Logs the **digest** (Next hashes the
  server error; the real error is in the server log via §3) — never the raw error.
- **`app/global-error.tsx`**: last-resort root boundary.
- **`app/not-found.tsx`** (+ segment-level): rendered by `notFound()` from loaders when a resource
  doesn't exist **for this principal/`weddingId`** — note: "not found" and "not authorized" are made
  **indistinguishable** to avoid leaking existence of another tenant's resource.
- Route handlers (`app/api/*`) return typed JSON: `{ ok:false, error:{ kind, message } }` with the
  right HTTP status (`400/401/403/404/409/429`), generic `500` on unexpected — **no body detail**.

### 6. Worker errors & retry interplay (ties to `05`/`06`)
- Handlers are **isolated** and **idempotent** (`05 §3`, `06 §3`). On failure a handler **logs with
  job context** (§3, `error` + `AppError.context`) and **rethrows only to let BullMQ retry** — it
  **never** surfaces to a web request (there is none).
- The per-job wrapper (`05 §2`) emits the single `job.completed`/`job.failed` line with
  `attempt`/`durationMs`. After final attempt, BullMQ moves the job to the failed set (kept, bounded,
  per `05`) — that, plus the error log + metric, is the alerting signal.
- `ExternalServiceError` (provider call) carries the **provider name + status** in `context` for the
  log, never in any user-facing field; external calls are timeout-wrapped (`05 §3`).

### 7. Monitoring hooks (`lib/observability/monitoring.ts`) — vendor TBD
Built as **interfaces with no-op defaults** (Sentry-or-similar can be wired later without touching
features):

```ts
export type ErrorTracker = {
  captureException: (error: unknown, context?: Record<string, unknown>) => void // redaction still applies
}
export type Metrics = {
  timing: (name: string, ms: number, tags?: Record<string, string>) => void
  increment: (name: string, tags?: Record<string, string>) => void
  gauge: (name: string, value: number, tags?: Record<string, string>) => void
}
```

- The §3 wrappers call `metrics.timing('request.duration'|'job.duration', durationMs, { route|queue })`
  and the unexpected-error path calls `errorTracker.captureException(err, ctx)`.
- Baseline metrics (names stable; backend TBD): **request duration**, **job duration**,
  **queue depth** (per `00 §5` queue, sampled by a `maintenance` repeatable, `05`), **send success
  rate** (from `messages.status`, `09`). These are **hooks** — emitting now, dashboards later.
- The error tracker must **scrub** the same fields as the logger redact list before sending anywhere.

## Caching
- None of its own. It defines the contract that cached read paths log misses/hits through the same
  request logger; cache correctness lives in `04`.

## Security & authorization
- This file *is* the leak-prevention layer. It enforces no auth itself, but every other feature's
  error/log path runs through it. `principalId`/`weddingId` in logs come from the resolved principal
  (`07`/`08`), never the URL.
- Rate-limited responses use `rateLimited(retryAfter)` (data from `04`); the retry hint is the only
  internal-ish detail exposed, and it is intentional + non-sensitive.

## Performance
- pino is async/low-overhead; **one** line per request/job (not per step). Redaction is configured on
  the logger (not per-call) so it adds no hot-path branching. Metrics calls are fire-and-forget.

## Testing
- Unit: each helper (`ok`/`invalid`/`unauthorized`/`notFound`/`conflict`/`rateLimited`) builds the
  exact `00 §1.2` shape; `toFieldErrors` maps Zod issues to **i18n keys**, never raw messages.
- **Leak test (the guardrail):** feed `withAction`/the route boundary a thrown `DatabaseError`
  carrying SQL/PII in `context`; assert the **returned** value (and route JSON) contains **only**
  `kind` + the generic i18n key — no SQL/stack/provider text — while the **log** captured the context.
- Redaction test: a log call including `token`/`passwordHash`/`cookie` emits them redacted.
- Worker: a throwing handler logs with job context and **rethrows** (so BullMQ retries) and never
  bubbles to a web path (`05`/`06`).

## Implementation steps
1. Add `pino` (Bun). `lib/observability/logger.ts` — base logger + `redact` list + `child` helpers
   for request and job context.
2. `lib/observability/result.ts` — `ActionResult`, `FieldErrors`, `ActionError`, the six helpers,
   `toFieldErrors` (Zod → i18n keys). **Keep identical to `00 §1.2`.**
3. `lib/observability/errors.ts` — `AppError` + `DatabaseError`/`ExternalServiceError`/`ConfigError`
   and the boundary mapping table behavior.
4. `withAction` wrapper (return `ActionResult`, catch throws → generic + log) used by every action.
5. `app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx`; route-handler JSON error mapper
   (kind → HTTP status, generic 500).
6. Wire the §3 logger into the `05` per-job wrapper (`queue/jobName/jobId/attempt`, one line).
7. `lib/observability/monitoring.ts` — `ErrorTracker`/`Metrics` interfaces + no-op defaults; call
   sites in the request/job wrappers. Vendor adapter deferred (D-obs).
8. Tests: helper shapes, the **leak guardrail**, redaction, worker rethrow-not-surface.

## Definition of done
- Inherits `README.md §6` (applicable parts). Plus, specifically:
  - `ActionResult<T>` + helpers exist in `lib/observability/result.ts` and are **structurally
    identical to `00 §1.2`** (same five `kind`s, i18n-key `message`, `fields`, `retryAfterSeconds`);
    00 points here as canonical.
  - **No stack trace / SQL / third-party error can reach a client or guest** — proven by the leak
    test on both the action boundary and a route handler.
  - Logger redacts secrets/PII/tokens; magic-link tokens and provider secrets are **never** logged.
  - Exactly one `request.completed` / `job.completed` line per request/job, with outcome + duration.
  - Worker handlers log + rely on retries; they never throw back to a request.
  - Error-tracking + metrics exist **behind interfaces** with no-op defaults (vendor TBD).

## Out of scope / future
- Concrete Sentry/OTel/metrics-backend adapters (D-obs) — wire the interface later, no feature
  change. Log shipping/retention, dashboards, alert routing, and tracing/correlation across `web`↔
  `worker` (propagate `requestId` → `jobId`) are deferred; see `33-future-backlog.md`.
