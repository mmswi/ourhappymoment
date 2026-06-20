# 29 — Wedding Analytics Dashboard  (project-features.md #19)

> Goal: a KPI dashboard summarizing the whole wedding — invitations sent, RSVP rate, expected guests,
> vendor payments remaining, accommodation occupancy, menu breakdown, budget status — fast, cached,
> and recomputed via worker rollups on the events that change the numbers.

## Status & dependencies
- Phase 6. Depends on (reads): `16-rsvp` (tally `01 §5`), `19-invitations` (`messages`), `21-vendors`
  (payments), `22-accommodation` (occupancy), `17-menu` (breakdown), `24-budget` (status), `15-guests`.
  Infra: `04` (cache), `05`/`06` (rollup jobs + events), `08`, `11`, `12`.
- This file **reads** other features; it does not own their tables.
- Decisions gating: none locked open.

## Golden rules in focus
- Reuse the **shared tally module** (`01 §5`) and each feature's own derived values — **never
  re-derive** counts with parallel queries.
- Aggregates are **cache-friendly**: Redis + Next cache with explicit invalidation on writes.
- `weddingId`-scoped; `analytics.view` (newlywed/planner).

## User stories / acceptance scenarios
- As a couple/planner, I open a dashboard showing, for my wedding:
  - **Invitations sent** (from `messages`/campaigns), **RSVP rate** + **expected guests**
    (tally `01 §5`), **menu breakdown** (`17`), **vendor payments remaining** (`21`),
    **accommodation occupancy** (`22`), **budget status** (planned vs actual, `24`).
- Numbers reflect recent changes within a short, predictable lag (cache TTL), and update when I act.
- (Planner) I can glance at a wedding's health from the dashboard list (`14`) — a few headline KPIs.

## Data model (Drizzle)
- Optional `analytics_snapshots` (`00` registry): `wedding_id`, `metric`, `value` (numeric/jsonb),
  `computed_at` — for trends/history. **Hot path does not require it**: the dashboard reads
  read-through caches (`cache:analytics:<weddingId>:<metric>`) recomputed from source tables.
- No new source-of-truth tables; this feature is a **read/aggregate** layer.

## Validation (Zod)
- `metricKeySchema` (the enumerated KPI keys). Snapshot payloads validated if persisted.

## Server layer (`features/analytics/server/`)
- `queries.ts`: `getDashboard(weddingId)` — assembles all KPIs, each via `getOrSet`
  (`cache:analytics:<weddingId>:<metric>`), pulling from the owning feature's query/tally:
  - `invitationsSent` ← count `messages` of invitation campaigns.
  - `rsvpRate`, `expectedGuests`, `attendanceRate` ← tally (`01 §5`).
  - `menuBreakdown` ← `getMenuSummary` (`17`).
  - `vendorBalanceRemaining` ← sum over `vendors`/`vendor_payments` (`21`).
  - `accommodationOccupancy` ← `22` occupancy query.
  - `budgetStatus` ← `24` planned-vs-actual.
  - Fetch independent KPIs **in parallel** (no waterfalls).
- `domain/` pure functions for any composition math (kept unit-testable).

## Events (the rollup triggers)
- Consume (handlers in `features/analytics/events/`, idempotent): `rsvp.submitted`/`rsvp.updated`,
  `invitation.sent`, `vendor.payment_recorded`, `accommodation.assigned`, `budget.updated`,
  `guest.*` → enqueue an **analytics rollup** job for that `weddingId` (debounced/coalesced via a
  deterministic jobId so a burst of RSVPs causes one recompute, not hundreds).
- Emit: `analytics.rollup_due` (timer/coalescer) → the rollup job.

## Background jobs
- **Rollup** (`analytics` queue): recompute the affected metric(s) for a `weddingId`, write the cache
  (and `analytics_snapshots` if trends are enabled), idempotent. Coalesce frequent triggers.
- A periodic `maintenance`/`analytics` repeatable job refreshes time-sensitive metrics (e.g.
  days-to-event, overdue payments) даже without writes.

## Caching
- `cache:analytics:<weddingId>:<metric>` (TTL minutes). Invalidated by the rollup on the relevant
  events. Cold cache recomputes identically from source (the cache is disposable).

## Routes & UI
- `/(app)/weddings/[weddingId]/analytics` — server component; KPI cards + small charts. **Stream**
  the shell and fill each KPI slot with Suspense so one slow source doesn't block the page.
- Compact KPI strip embedded in the wedding overview / planner dashboard list (`14`).
- States: loading (per-card skeletons), empty (pre-data), error (per-card, isolated).

## i18n
- Namespace `analytics.*`. Numbers/percentages/currency localized; "X of Y" phrased translation-safely
  (no fragment concatenation); never color-only (labels + values).

## Security & authorization
- `analytics.view`; `weddingId` server-resolved. Aggregates must not leak another tenant's data; each
  source query is already `weddingId`-filtered. Guests have no analytics access.

## Accessibility
- Charts have text/table equivalents (not color-only); KPI cards are readable in order; AA contrast.

## Performance
- Parallel KPI fetches + per-card Suspense; cached aggregates; rollups coalesced. No N+1; the dashboard
  must stay fast even for large weddings (read caches, not full scans, on the hot path).

## Testing
- Unit: composition math (rates, remaining balances, occupancy %, budget status) on fixtures; rollup
  coalescing/idempotency (a burst → one recompute).
- Integration: an RSVP change → rollup → dashboard reflects it after invalidation; cross-tenant
  isolation (no bleed); cold-cache equals warm-cache results.

## Implementation steps
1. Define the KPI metric keys + the per-KPI source mapping (reusing each feature's query/tally).
2. `getDashboard` with parallel `getOrSet` per metric; composition math in `domain/` (+ tests).
3. Analytics event handlers (enqueue coalesced rollups) + the rollup job (recompute + cache).
4. Optional `analytics_snapshots` for trends + a periodic refresh job.
5. Dashboard UI (streamed KPI cards) + the compact strip for `14`.
6. Tests (above).

## Definition of done
- Inherits `README.md §6`. Plus: all seven KPIs render from cached aggregates, recompute via coalesced
  idempotent rollups on the right events, reuse the shared tally/feature queries (no re-derived counts),
  stream with per-card Suspense, and never leak across tenants.

## Out of scope / future
- Cross-wedding analytics for planners/agencies (`32` CRM revenue/portfolio), benchmark comparisons,
  exportable reports, historical trend charts beyond basic snapshots.
