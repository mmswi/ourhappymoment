# 03 — Database (Drizzle + Postgres)

> Goal: a single typed Drizzle client over Postgres, per-feature schemas composed for migrations,
> SQL migrations committed to the repo, and the data-access conventions every `server/` module obeys.

## Status & dependencies
- Phase 1 (foundation). Depends on: `02-scaffolding-and-tooling.md` (env), `00-conventions-and-registry.md`.
- Blocks: everything with a table (all feature files), `01-data-model.md` implementation.
- Decisions gating this file: none locked open. (D7 hosting affects where PG runs, not the schema.)

## Golden rules in focus
- All data access lives in `server/` modules; **UI never imports the db client**.
- Every tenant query **filters by `weddingId`**; authorization happens one layer up.
- Drizzle parameterization only — **never** build SQL by string concatenation.
- Money = integer minor units; timestamps = `timestamptz` UTC.

## What to build

### 1. The client (`lib/db/client.ts`)
- One `pg` `Pool` (env: `DATABASE_URL`, pool size from env). Long-lived (Node runtime, not edge).
- One `drizzle(pool, { schema })` instance exported as `db`. `import 'server-only'` at the top.
- Export typed helpers: `db`, and a `withTransaction(fn)` wrapper for multi-table mutations.

### 2. Schema composition (NOT a barrel)
- Each feature owns `features/<x>/schema/<table>.ts` with `pgTable(...)` definitions + relations.
- `lib/db/schema.ts` imports each table module **explicitly** and assembles the `schema` object
  that the Drizzle client and drizzle-kit need. This is the migration/client composition point —
  it is *not* an import barrel: **app/feature code imports tables from their source module**
  (`features/guests/schema/guests.ts`), never from `lib/db/schema.ts`.
- Shared enums (`00 §7`) live in `lib/db/enums.ts` as `pgEnum(...)` and are imported by the tables
  that use them (so the enum exists once in the DB).

### 3. Migrations
- Use `drizzle-kit generate` → SQL files in `lib/db/migrations/`, **committed**. Never mutate the
  DB by hand; never `push` against a shared DB.
- A migration runner (`lib/db/migrate.ts`) applied on deploy and in test setup.
- Migration discipline: additive first; enum values are added, never renamed (they're persisted).
  Destructive changes get their own reviewed migration.

### 4. Conventions (enforced in review + types)
- DB identifiers `snake_case`; TS `camelCase`; map explicitly in `pgTable` column definitions.
- Every tenant table: `wedding_id uuid not null references weddings(id) on delete cascade` + an
  index on `wedding_id`; composite indexes for common filters (status, table_id, menu_id, created_at).
- `id uuid default gen_random_uuid() primary key`; `created_at`/`updated_at timestamptz not null
  default now()` (touch `updated_at` in mutations).
- Money columns `*_minor integer` + a `currency` column (default `RON`).
- Foreign keys carry an explicit `onDelete` (`cascade` for child rows, `set null` for optional refs).
- Prefer **keyset/cursor pagination** for large lists (guest list, photo feed) over `OFFSET`.

### 5. Data-access shape
- `features/<x>/server/queries.ts`: read functions; **first argument is `weddingId`**; return typed
  DTOs (not raw rows where shaping is needed); no N+1 (join or batch with `inArray`).
- `features/<x>/server/mutations.ts`: pure writes; multi-table writes in `withTransaction`; touch
  `updated_at`; return the data the action needs to emit its event.
- Cross-tenant safety: even with FKs, **mutations validate that referenced ids
  (`table_id`, `menu_id`, `guest_group_id`) belong to the same `weddingId`** (`01 §7`).

## Testing
- Integration tests run against a disposable Postgres (Testcontainers or a dedicated test DB), with
  migrations applied in setup.
- Cover: a tenant query cannot return another wedding's rows; the `01 §7` invariants
  (one rsvp per group, same-wedding FKs, cascade deletes); keyset pagination correctness.

## Implementation steps
1. Add `pg` + `drizzle-orm` + `drizzle-kit` (Bun). Configure `drizzle.config.ts` (schema glob, out dir, `DATABASE_URL`).
2. `lib/db/enums.ts` — all `pgEnum`s from `00 §7`.
3. `lib/db/client.ts` — pool + `db` + `withTransaction`, `server-only`.
4. `lib/db/schema.ts` — explicit composition of every feature's tables (grows as features land).
5. `lib/db/migrate.ts` — runner; wire into deploy + test setup.
6. Implement the `01-data-model.md` tables first (users, weddings, wedding_members, guest_groups, guests, rsvps); generate the initial migration.
7. Write the data-layer integration test harness (spin DB, migrate, seed, teardown).

## Definition of done
- Inherits `README.md §6`. Plus: `db` is the only place importing `pg`; no feature imports
  `lib/db/schema.ts`; initial migration creates the frozen core tables; tenant-isolation test passes.
