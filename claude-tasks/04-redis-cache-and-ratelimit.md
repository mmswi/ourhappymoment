# 04 — Redis (cache, sessions, rate limiting)

> Goal: one ioredis client and a small set of typed helpers for caching (with TTL + invalidation),
> session storage, and rate limiting. The cache is **disposable**: a cold cache must always be
> correct, just slower.

## Status & dependencies
- Phase 1 (foundation). Depends on: `02-scaffolding-and-tooling.md` (env). Pairs with `05` (BullMQ
  also uses Redis — separate connection).
- Blocks: `07-auth` (sessions), every cached read path, every rate-limited endpoint.

## Golden rules in focus
- Every cache key has an explicit **TTL** and a defined **invalidation** trigger.
- Key convention `ourhappymoment:<domain>:<scope>:<id>` (`00 §5`).
- Rate-limit public endpoints (magic-link issue/verify, RSVP submit, uploads, AI).

## What to build

### 1. Client (`lib/redis/client.ts`)
- One ioredis connection for cache/sessions/rate-limit, `server-only`, configured from env
  (`REDIS_URL`). **BullMQ gets its own connection** (`05`) — do not share the blocking one.
- Sensible defaults: `maxRetriesPerRequest`, `enableReadyCheck`, key prefix helper.

### 2. Cache helpers (`lib/redis/cache.ts`)
- `cacheKey` builders mirroring `00 §5` (e.g. `cacheKey.weddingSite(slug)`,
  `cacheKey.rsvpStats(weddingId)`), so keys are never hand-spelled.
- `getOrSet<T>({ key, ttlSeconds, load })` — typed read-through; `load` recomputes from Postgres on
  miss. JSON-(de)serialize with a Zod parse on read so a poisoned/old value can't crash callers.
- `invalidate(...keys)` and domain helpers (`invalidateRsvp(weddingId)` clears stats + menu-summary
  + analytics for that wedding).
- `cacheTag.*` — the parallel Next.js `revalidateTag` tag names (same scopes) so RSC fetch caching
  and Redis caching invalidate together from one place.

### 3. Sessions (`lib/redis/session.ts`) — used by `07-auth`
- `createSession`, `readSession`, `touchSession` (sliding TTL), `destroySession` for **user**
  sessions (`ourhappymoment:session:<id>`).
- `createGuestSession`, `readGuestSession`, `destroyGuestSession` for **guest** magic-link sessions
  (`ourhappymoment:guestsession:<id>`), bound to `{ guestId, guestGroupId, weddingId, scope }`.
- Session payloads are Zod-validated on read.

### 4. Rate limiter (`lib/redis/rate-limit.ts`)
- `rateLimit({ action, key, limit, windowSeconds }) → { ok, remaining, retryAfter }`, implemented
  with an atomic Lua script (sliding window or token bucket) so concurrent requests can't overspend.
- Key `ourhappymoment:ratelimit:<action>:<key>` (`key` = ip / phone / weddingId as appropriate).
- Named presets for the canonical actions: `magicLinkIssue`, `magicLinkVerify`, `rsvpSubmit`,
  `uploadInit`, `aiGenerate`.

### 5. Idempotency lock (`lib/redis/lock.ts`)
- `withLock({ resource, ttlSeconds }, fn)` single-flight helper (`ourhappymoment:lock:<resource>`)
  for event handlers and dedupe-sensitive paths (`05`/`06` reference it).

## Caching policy
- Cache **public/aggregate** reads (wedding site, rsvp stats, menu summary, analytics, timeline),
  never per-mutation authority data. Writes invalidate the affected keys **in the same action**
  after the event emits (stale RSVP counts are a bug).
- TTLs from `00 §5`. Treat all values as reconstructible.

## Testing
- Unit: rate limiter rejects the (limit+1)-th call in a window and recovers after it; `getOrSet`
  returns fresh on miss and cached on hit; invalidation removes the right keys.
- Concurrency: parallel `rateLimit` calls never exceed `limit` (Lua atomicity).

## Implementation steps
1. Add `ioredis` (Bun). `lib/redis/client.ts`.
2. `lib/redis/cache.ts` (+ `cacheKey`, `cacheTag`, `getOrSet`, `invalidate`).
3. `lib/redis/session.ts` (user + guest sessions).
4. `lib/redis/rate-limit.ts` (Lua sliding window + presets).
5. `lib/redis/lock.ts`.
6. Tests for rate limiter + cache invalidation.

## Definition of done
- Inherits `README.md §6`. Plus: no raw key strings outside `cacheKey`; every preset action is
  rate-limited; cold cache reproduces identical results to warm; BullMQ uses a separate connection.
