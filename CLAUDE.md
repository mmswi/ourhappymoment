# CLAUDE.md

> Project codename: **ourhappymoment** (placeholder — rename to taste).
> A multi-tenant SaaS for planning Romanian weddings end to end: public wedding sites,
> RSVP, guest/vendor/table/accommodation management, a guest photo feed, analytics, and
> AI assistance. Roles: **newlyweds**, **wedding planners** (manage many weddings), and
> **guests** (magic-link, no account). Languages: Romanian + English (more later).
>
> This file is the contract for how we build. Read it before writing any code. Feature
> specs will be added later and must follow everything here.

---

## Golden rules (the non-negotiables)

1. **ESM + named exports only.** No `default` exports anywhere.
2. **No barrel files.** No `index.ts` that only re-exports. Import from the source module.
3. **Arrow functions only.** No `function` declarations.
4. **Destructure object arguments at 3+ parameters.** 1–2 params may be positional.
5. **Positive boolean names**, and **extract conditions into named consts** before branching.
6. **Server Components by default.** Push `'use client'` as far down the tree as possible.
7. **Validate every boundary with Zod** (HTTP input, server actions, env, queue payloads).
8. **Authorize on the server, every time.** Never trust the client or a URL.
9. **Heavy / slow / external work goes to a background job** — never inside a request.
10. **Everything is scoped to a `weddingId`** and gated by membership/role.

If a change would violate one of these, stop and flag it rather than working around it.

---

## Tech stack

- **Framework:** Next.js (App Router) + React + **TypeScript (strict)**.
- **Database:** PostgreSQL via **Drizzle ORM** (typed schema, SQL migrations).
- **Cache / sessions / queue backend:** **Redis** (`ioredis`).
- **Background jobs / events:** **BullMQ** (Redis-backed) running in a **separate worker process**.
- **Validation:** **Zod** at all trust boundaries.
- **Auth:** **Custom** — Redis-backed sessions + signed magic links + RBAC. No third-party auth SDK.
- **Runtime:** Node.js (long-lived server, not edge/serverless) so we can hold Redis/PG pools and run workers.
- **Package manager / toolkit:** **Bun** (install, scripts, test runner).
- **Lint / format:** **Biome** (enforces the coding standards above — no default exports, no barrels, arrow-only — wherever it can).
- **Object storage:** S3-compatible (media: photos/videos, contract uploads, gallery ZIPs).

> Styling, email/WhatsApp providers, and storage vendor are listed in **Decisions to confirm** — pick before building the relevant feature.

---

## Architecture

### Runtime topology

Two processes share the same codebase:

- **`web`** — the Next.js app (UI, route handlers, server actions). Handles requests, reads/writes PG, reads/writes Redis cache, and **emits events / enqueues jobs**. Does no slow work inline.
- **`worker`** — a Node process that consumes BullMQ queues: sending invitations and reminders, photo processing/moderation, analytics rollups, AI generation, ZIP exports. Scales independently.

The web process must return fast. Anything that touches a third party, processes media, or fans out to many recipients is a job.

### Data layer

- One Drizzle schema **per feature**, colocated (`features/<x>/schema/*.ts`), composed into a single Drizzle client in `lib/db`.
- Migrations are SQL files committed to the repo; never mutate the DB by hand.
- **All data access lives in `server/` modules** (query + mutation functions). UI never imports the db client directly.
- Every query that reads tenant data **filters by `weddingId`** and assumes the caller is already authorized — authorization happens one layer up, in the action/route handler.
- Money as integer minor units (bani/cents); never floats. Timestamps in UTC (`timestamptz`); format in the UI.

### Caching (Redis)

- Use for: **sessions**, **read caches** (public wedding site, analytics aggregates), **rate limiting** (magic-link issuance, RSVP submits, uploads), and the **BullMQ** backend.
- Key convention: `ourhappymoment:<domain>:<scope>:<id>` (e.g. `ourhappymoment:cache:wedding-site:mihai-si-andreea`).
- Every cache key has an explicit **TTL**. On write paths, **invalidate** the affected keys — stale RSVP counts are a bug.
- Treat the cache as disposable: a cold cache must always be correct, just slower.

### Events & background jobs

- **Domain events** are emitted from server mutations *after* the state change commits.
- Event names are `<aggregate>.<pastTenseAction>`: `rsvp.submitted`, `guest.invited`, `reminder.due`, `photo.uploaded`, `vendor.payment_recorded`.
- Events are **typed** (a central registry maps event name → payload schema). Emitting an unknown/mistyped event is a compile error.
- A thin **event bus** abstraction sits over BullMQ. Emitting an event enqueues a job; subscribers are job handlers in the worker.
- Handlers are **idempotent** (jobs can retry), **isolated** (one failing handler can't break another), and **never throw back to the request** — they log and rely on queue retries/backoff.
- Scheduled work (reminder campaigns: 60/30/14/7 days out, custom reminders) uses BullMQ **delayed/repeatable** jobs, computed from the event date.

### Auth (we own it)

- **Sessions:** opaque session id in an `httpOnly`, `Secure`, `SameSite=Lax` cookie; session data in Redis with sliding TTL. No JWTs for app sessions.
- **Passwords:** **Argon2id**. Never log or return password material.
- **Guests:** **signed magic links** (`/i/<token>`) — short, single-purpose, TTL'd, rate-limited to issue and to verify. A magic link grants access to exactly one wedding's guest scope and nothing else.
- **CSRF:** protect all mutations (server actions / non-GET handlers).
- **RBAC:** roles are `newlywed`, `planner`, `guest`. Authorization is **resource-based**: "is this principal a member of this `weddingId`, and does their role permit this action?" Centralize this check; call it in every mutation and protected loader.
- Assume every id in a URL is attacker-controlled. Re-check ownership server-side.

### Multi-tenancy

- A wedding is the tenant boundary. A planner can own/access many weddings; a newlywed couple typically one.
- Membership is an explicit join (`wedding_members`: principal × wedding × role). Access is granted through membership, never inferred from the URL slug.

---

## Project structure

Feature-first, not layer-first. Group by domain; keep routes thin.

```
src/
  app/                      # Next.js routes ONLY — thin; delegate to features/server
    (public)/[weddingSlug]/ # guest-facing wedding site
    (app)/                  # authenticated dashboards (newlyweds, planners)
    i/[token]/              # magic-link entry
    api/                    # route handlers (webhooks, uploads, etc.)
  features/
    rsvp/
      components/           # feature UI (server + client components)
      server/               # queries.ts, mutations.ts, actions.ts (server-only)
      events/               # handlers for this feature's domain events
      schema/               # drizzle tables for this feature
      validation.ts         # zod schemas
      types.ts
    guests/  vendors/  tables/  accommodation/  gallery/  analytics/  ai/  ...
  lib/
    db/                     # drizzle client + migration setup
    redis/                  # ioredis client, cache helpers, rate limiter
    events/                 # event bus, event registry (name -> payload schema)
    queue/                  # bullmq queues + worker bootstrap
    auth/                   # sessions, password hashing, magic links, rbac
    env.ts                  # zod-validated environment
  components/               # shared, domain-agnostic UI primitives
  i18n/                     # message catalogs + helpers
worker/                     # worker process entrypoint (consumes queues)
```

No file re-exports the contents of a folder. Import the exact module you need.

---

## Coding standards

### Modules & exports

```ts
// ✅ named, arrow
export const submitRsvp = async (input: SubmitRsvpInput) => { /* ... */ }

// ❌ default export
export default submitRsvp
// ❌ function declaration
export function submitRsvp() {}
```

No barrel files:

```ts
// ❌ src/features/rsvp/index.ts
export * from './components/rsvp-form'

// ❌ import { RsvpForm } from '@/features/rsvp'
// ✅ import { RsvpForm } from '@/features/rsvp/components/rsvp-form'
```

### Functions & arguments

Destructure object arguments at **3+** params; 1–2 may be positional.

```ts
// ✅ 1–2 args: positional
const seatGuest = (tableId: string, guestId: string) => { /* ... */ }

// ✅ 3+ args: single destructured object + named input type
type AssignRoomInput = {
  weddingId: string
  guestId: string
  roomId: string
  checkIn: Date
  checkOut: Date
}
const assignRoom = ({ weddingId, guestId, roomId, checkIn, checkOut }: AssignRoomInput) => { /* ... */ }
```

Keep functions small and single-purpose. Prefer pure functions; isolate side effects.

### Naming

- **Positive booleans:** `isConfirmed`, `hasGuests`, `canEditWedding` — not `isNotDeclined`, `noGuests`, `cannotEdit`.
- Functions are verbs (`createWedding`, `recordPayment`); values are nouns.
- No abbreviations that aren't already domain terms. `attendeeCount`, not `attCnt`.
- File names: `kebab-case.ts`. Components in `kebab-case.tsx` exporting a `PascalCase` component.

### Booleans & conditionals

Extract conditions into named consts before branching. No deeply nested or negated boolean soup.

```ts
// ❌
if (!guest.notConfirmed && rows.length > 0 && status !== 'declined') { /* ... */ }

// ✅
const isConfirmed = guest.rsvpStatus === 'confirmed'
const hasRows = rows.length > 0
if (isConfirmed && hasRows) { /* ... */ }
```

Prefer early returns / guard clauses over nesting.

### TypeScript

- `strict: true`. No `any` — use `unknown` and narrow. No non-null `!` to silence the compiler; prove it.
- Let inference work for locals; be explicit at module boundaries (params, return types of exported functions, public types).
- Derive types from runtime schemas where possible (`z.infer<typeof schema>`) so validation and types can't drift.
- Model invalid states out of existence (discriminated unions over loose flags).

### React & Next patterns

- **Server Components by default.** Add `'use client'` only for interactivity (drag-drop planner, forms with live validation), and keep client boundaries small and leaf-ward.
- **Mutations via Server Actions** (or route handlers for webhooks/uploads). Actions: validate (Zod) → authorize → mutate → emit event → revalidate.
- **No `useEffect` for data fetching.** Fetch on the server; stream with Suspense.
- Co-locate components with their feature. Shared primitives go in `src/components`.
- Prefer composition over configuration-heavy mega-components.
- Minimal client state. If a global client store is genuinely needed (e.g. the seating planner), keep it local to that feature; don't introduce app-wide client state for server data.

### Styling

- Decide once (see Decisions to confirm) and apply consistently. Whatever we pick: design tokens for color/spacing/type, **no magic numbers**, and components must meet the accessibility rules below.

### Error handling & validation

- Validate at the edge with Zod: HTTP bodies/params, server-action inputs, env (`lib/env.ts`), and **queue job payloads**.
- Distinguish **expected** outcomes (validation failure, not found, unauthorized → typed, returned to UI) from **unexpected** errors (thrown, logged, surfaced as a generic failure).
- Never leak internal details (stack traces, SQL, third-party errors) to clients or guests.
- Wrap external calls (email/WhatsApp/storage/AI) with timeouts and explicit failure handling; these only run in the worker, where retries apply.

### Keep the code readable and maintainable for humans
- A junior developer should be able to easily navigate the code and understand what each part of code does.

---

## Web performance

- **Ship less JS:** RSC first; lazy-load heavy client widgets with `next/dynamic`; code-split by route and by feature.
- **Images & fonts:** `next/image` for all media (the gallery especially), `next/font` self-hosted. Serve responsive sizes; lazy-load below the fold.
- **No fetch waterfalls:** parallelize independent server data; stream the page shell and fill slots with Suspense.
- **Cache deliberately:** public wedding sites and analytics aggregates are cache-friendly (Redis + Next cache) with explicit invalidation on writes.
- **Bundle discipline:** keep imports tree-shakeable (named imports, no barrels — also why we ban them); avoid pulling whole libraries for one helper; watch the client bundle.
- **DB:** index by `weddingId` + common filters (status, table, menu); paginate guest lists and the feed; avoid N+1 in loops.
- Budget the guest-facing site for fast first load on mobile networks (Romanian guests on phones at venues). The public site should be near-static.

---

## Accessibility (WCAG 2.1 AA target)

- **Semantic HTML first;** ARIA only to fill genuine gaps, never to paper over non-semantic markup.
- **Keyboard operable everywhere.** The drag-and-drop **table planner must have a full keyboard path** (select guest → move to table) and announce changes — drag-drop is an enhancement, not the only way.
- **Focus management:** visible focus rings; trap and restore focus in modals; move focus sensibly after magic-link entry and RSVP submission.
- **Forms:** every input has a real `<label>`; errors are programmatically associated and announced (`aria-live`), not color-only. RSVP and guest import must be fully accessible.
- **Color & contrast:** meet AA contrast; never rely on color alone to convey status (confirmed/declined/pending need text/icons too).
- **Motion:** honor `prefers-reduced-motion` for hero media, countdowns, and feed animations.
- **Language:** set `lang` correctly per the active locale; keep DOM structure translation-safe.
- Test with keyboard-only and a screen reader before calling a feature done.

---

## Security

- Validate and sanitize all input (Zod); rely on Drizzle's parameterization — never build SQL by string concatenation.
- **Rate-limit** public endpoints: magic-link issuance/verification, RSVP submits, photo uploads, AI endpoints. Back it with Redis.
- **File uploads:** verify type/size server-side, never trust client MIME, generate safe storage keys, scan/limit before serving; serve user media from storage, not the app origin.
- Secrets only via env, validated at startup; nothing secret in the client bundle or logs.
- Lock down magic-link scope hard (one wedding, one purpose, short TTL); assume links get forwarded.
- Set security headers; CSRF on mutations; httpOnly/Secure cookies as above.

---

## Internationalization

- **No hard-coded user-facing strings** — everything goes through the message catalog (`i18n/`), Romanian + English now, German/Italian/French later.
- Format dates, numbers, and currency per locale; store canonical data (UTC, minor units) and localize at render.
- Keep layouts resilient to longer translations; avoid concatenating sentence fragments.

---

## Testing

- **Unit-test domain logic** (RSVP tallies, menu/meal counts, seating capacity validation, budget math, attendance estimates) — pure functions, easy to cover.
- **Integration-test** critical server flows: auth/session, magic-link RSVP, guest import, event → handler → side effect (with the queue mocked or run in-process).
- Test **idempotency** of event handlers and **authorization** (a principal cannot touch a wedding they don't belong to).
- Don't chase coverage on trivial UI; prioritize money, attendance, and access-control paths.

---

## Git & workflow

- Small, focused PRs; one concern each.
- Conventional commit prefixes (`feat:`, `fix:`, `refactor:`, `perf:`, `chore:`).
- Type-check, lint, and tests must pass before merge. Lint enforces the rules above (no default exports, no barrels, arrow-only) wherever it can.

---

## Decisions to confirm (pick before building the relevant feature)

- **Styling:** Tailwind vs CSS Modules vs other — choose once, then lock tokens.
- **Email + WhatsApp providers:** transactional email + WhatsApp Business API vendor for invitations/reminders.
- **Object storage vendor:** S3-compatible target (e.g. Cloudflare R2) for media + ZIP exports.
- **AI provider integration:** for invitation/website copy, FAQ, reminders, and attendance prediction — runs in the worker.
- **Hosting / deploy:** where `web` and `worker` run, and how Redis/PG are provisioned.
- **Client data layer (if any):** whether the seating planner / dashboards need a client query/state lib, or server data + actions suffice.