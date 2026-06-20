# 05 — Queue & Worker (BullMQ)

> Goal: the `worker` process and the BullMQ queues it consumes. The `web` process only **enqueues**;
> all heavy/external/fan-out work runs here, idempotently, with retries and backoff.

## Status & dependencies
- Phase 1 (foundation). Depends on: `02` (env), `04` (Redis — separate BullMQ connection).
- Blocks: `06-event-bus` (sits on the `events` queue), and every feature that does background work.

## Golden rules in focus
- Heavy/slow/external work goes to a background job — never in a request.
- Handlers are **idempotent**, **isolated** (one failure can't break another), and **never throw
  back to the request** — they log and rely on queue retries/backoff.
- Queue **job payloads are validated with Zod** like any other boundary.

## What to build

### 1. Queue definitions (`lib/queue/queues.ts`)
- The canonical queues from `00 §5`: `events`, `messaging`, `media`, `ai`, `analytics`, `maintenance`.
- Each queue: a `Queue` instance (web side, for enqueue) and typed `enqueue<Queue>(jobName, payload, opts)`
  helpers. BullMQ connection from `lib/queue/connection.ts` (its own ioredis, **not** the cache one).
- Default job options: `attempts` (e.g. 5), exponential `backoff`, `removeOnComplete` (bounded),
  `removeOnFail` (keep for inspection, bounded).

### 2. Worker bootstrap (`worker/main.ts`, entry for the `worker` process)
- Starts a `Worker` per queue, each with a concurrency setting from env.
- Registers handlers: maps `(queue, jobName) → handler`. Handlers are imported from feature
  `events/` and job modules — explicitly, no barrels.
- Graceful shutdown (SIGTERM): stop accepting, finish in-flight, close connections.
- A single place that wires logging/metrics around every job (start, success, fail, duration).

### 3. Job conventions
- Every job payload has a Zod schema in the owning feature; the worker **parses on receive** and
  fails fast (to the failed set) on invalid payloads — it never trusts the enqueuer blindly.
- **Idempotency:** jobs are safe to run twice. Use a deterministic `jobId` where dedupe matters
  (e.g. `reminder:<weddingId>:<offsetDays>`), and/or `withLock` (`04`) + an idempotency check
  (has this message already been sent? row exists?). Side effects check-then-act.
- **Isolation:** a handler catches its own errors, logs with context, and rethrows only to let
  BullMQ retry — it never lets one job's failure cascade.
- **External calls** (email/WhatsApp/storage/AI) are wrapped with timeouts + explicit failure
  handling; they exist **only** in the worker.

### 4. Scheduling
- Delayed jobs (`enqueue(..., { delay })`) for one-off future work.
- Repeatable jobs for periodic sweeps (`maintenance`: expire magic links, expire gallery exports,
  recompute analytics) and for reminder scheduling.
- Reminder campaigns (`19`) compute send times from `weddings.event_date` (60/30/14/7 days before)
  and enqueue delayed jobs; a deterministic `jobId` prevents double-scheduling.

## Testing
- Run handlers **in-process** in integration tests (call the handler with a fabricated job) — no
  live Redis required for logic tests.
- Idempotency test: invoking a handler twice with the same payload produces one side effect.
- Payload-validation test: a malformed payload is rejected, not processed.

## Implementation steps
1. Add `bullmq` (Bun). `lib/queue/connection.ts` (dedicated ioredis).
2. `lib/queue/queues.ts` — queues + typed `enqueue*` helpers + default job options.
3. `worker/main.ts` — workers, handler registry, graceful shutdown, per-job logging wrapper.
4. A `job-context` helper that parses payloads (Zod) + provides logger + `withLock`.
5. Wire the `worker` process script (Bun) and a healthcheck.
6. Tests: in-process handler harness; idempotency; payload validation.

## Definition of done
- Inherits `README.md §6` (the parts that apply). Plus: `web` never processes a job inline; every
  job payload is Zod-parsed in the worker; a handler can run twice safely; SIGTERM drains cleanly.
