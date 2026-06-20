# 06 — Event Bus & Typed Registry

> Goal: a thin, **type-safe** domain-event layer over BullMQ. Emitting an event enqueues a job on
> the `events` queue; subscribers are idempotent handlers in the worker. Emitting an unknown or
> mistyped event is a **compile error**.

## Status & dependencies
- Phase 1 (foundation). Depends on: `05` (the `events` queue), `03`/`04` (handlers touch db/cache).
- Blocks: every feature that emits or handles a domain event (most of them).

## Golden rules in focus
- Events are emitted from server mutations **after** the state change commits.
- Events are **typed**: a central registry maps event name → payload schema.
- Handlers are idempotent, isolated, and never throw back to the request.

## What to build

### 1. The registry (`lib/events/registry.ts`)
- A single object mapping every event name (`00 §4`) to its Zod payload schema:
  ```ts
  export const eventRegistry = {
    'rsvp.submitted': z.object({ weddingId: z.string().uuid(), guestGroupId: z.string().uuid(), status: rsvpStatusSchema }),
    'photo.uploaded': z.object({ weddingId: z.string().uuid(), photoId: z.string().uuid() }),
    // ...one entry per event in 00 §4
  } as const
  export type EventName = keyof typeof eventRegistry
  export type EventPayload<N extends EventName> = z.infer<(typeof eventRegistry)[N]>
  ```
- Adding a new event = adding a registry entry first (so the type exists), then emitting it.

### 2. Emit (`lib/events/emit.ts`, web side)
- `emit<N extends EventName>(name: N, payload: EventPayload<N>): Promise<void>`
  - Validates `payload` against `eventRegistry[name]` (defensive — types should already guarantee it).
  - Enqueues onto the `events` queue with `jobName = name`.
- Called **after commit** in the action pipeline (`00 §1.1`, step 4). Never `await` slow work here —
  emit only enqueues.

### 3. Subscribe (`lib/events/subscribe.ts` + worker wiring)
- A `subscribe(name, handler)` registry: many handlers may listen to one event. Each handler:
  - receives the parsed, typed payload;
  - is **idempotent** (check-then-act, or `withLock`);
  - is **isolated** — its errors are caught and logged; one handler failing does not stop the others;
  - may **enqueue follow-up jobs** on specialized queues (`messaging`/`media`/`ai`/`analytics`) for
    the actual heavy work, rather than doing it inline.
- The worker's `events` consumer looks up all handlers for the job's `name`, parses the payload with
  `eventRegistry[name]`, and runs each handler in isolation (e.g. `Promise.allSettled`), with
  per-handler retry semantics (a failed handler can be retried without re-running succeeded ones —
  use distinct child jobs or idempotency to make redelivery safe).

### 4. Handler placement
- Handlers live in `features/<x>/events/<event-name>.ts` (one file per subscribed event), registered
  at worker bootstrap (`05`). No barrels — the worker imports each handler module explicitly.

## Worked example (the RSVP fan-out)
```
web: recordRsvp() commits ──▶ emit('rsvp.submitted', { weddingId, guestGroupId, status })
                                     │ (enqueue on `events`)
worker `events` consumer ───────────┤ parse payload via registry
   ├─ features/rsvp/events/rsvp.submitted.ts        → invalidate rsvp-stats + menu-summary caches
   ├─ features/analytics/events/rsvp.submitted.ts   → enqueue analytics rollup (analytics queue)
   └─ features/ai/events/rsvp.submitted.ts          → enqueue prediction refresh (ai queue)
```

## Testing
- Type test: emitting an unregistered name or a wrong payload shape fails to compile.
- Unit: each handler is idempotent (run twice → one effect) and isolated (throwing handler A does
  not prevent handler B from running).
- Integration: emit → worker → handler side effect, with the queue run in-process.

## Implementation steps
1. `lib/events/registry.ts` — schemas for **all** `00 §4` events.
2. `lib/events/emit.ts` — typed emit (validate + enqueue on `events`).
3. `lib/events/subscribe.ts` — handler registry + isolation runner.
4. Wire the `events` consumer in `worker/main.ts` (`05`) to dispatch by `jobName`.
5. Add the first handlers as their features land; keep registration explicit.
6. Tests: compile-time type test, idempotency, isolation, round-trip.

## Definition of done
- Inherits `README.md §6` (applicable parts). Plus: the registry covers every event in `00 §4`;
  `emit` is the only way events are produced; a mistyped emit won't compile; handlers are proven
  idempotent + isolated.
