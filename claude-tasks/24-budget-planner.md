# 24 — Budget Planner  (project-features.md #18)

> Goal: plan the wedding budget as categories → line items, track **planned vs paid (actual) vs
> remaining** per category and overall, and feed actuals from vendor payments (`21`). The highest-
> stakes money math in the app — every figure is integer minor units + currency.

## Status & dependencies
- Phase 4. Depends on: `00` (names: `budget_categories`, `budget_items`, `budget.updated`,
  `budget.manage`), `01 §6` (money = minor units + currency), `21-vendor-management.md`
  (`vendors`, `vendor_payments`, `vendor.payment_recorded`), `08` (tenancy), `06` (events), `11`, `12`.
- Blocks: feeds `29-analytics` (budget status KPI). Consumed by nothing else.
- Decisions gating: none — all locked. (Currency defaults to the wedding's `RON` per `01 §6`.)

## Golden rules in focus
- **Money is integer minor units + a `currency`** (`01 §6`). Never floats; all arithmetic in minor
  units; localize only at render via the i18n money formatter (`11`).
- `weddingId`-scoped, gated by `budget.manage` (`00 §2`) — newlywed/planner only; guests denied.
- Heavy/cross-aggregate work (recomputing actuals from vendor payments) runs in an **idempotent
  event handler**, not inline in the request.

## User stories / acceptance scenarios
- As a couple/planner, I see **default categories** seeded on wedding creation — venue, food, music,
  photography, flowers, accommodation, other — each with a planned amount I can edit, plus add/rename/
  reorder/delete my own categories.
- I can add **line items** under a category (name, planned, optional notes) and record what's actually
  **paid** (actual) on each, manually.
- I can **link a line item to a vendor** (`21`); its actual is then derived from that vendor's recorded
  payments — I don't double-enter what the vendor module already tracks.
- I see, per category and in total: **planned**, **actual (paid)**, **remaining** (`planned − actual`),
  and **over/under** flags — and a budget-vs-actual view for analytics (`29`).

## Data model (Drizzle)
- Owns `budget_categories` (`00`): `wedding_id`, `name`, `planned_minor` (bigint, default 0),
  `currency` (default `RON`), `sort_order` (integer), timestamps. Index on `wedding_id`. The category
  `planned_minor` is the budget **target/cap**; item `planned_minor` values **roll up** into a category
  total — the UI shows both (target alongside the rolled-up item total).
- Owns `budget_items` (`00`): `wedding_id`, `budget_category_id` (FK → `budget_categories`,
  `onDelete: cascade`), `name`, `planned_minor` (bigint, default 0), `actual_minor` (bigint,
  default 0), `vendor_id`? (FK → `vendors`, `onDelete: set null`), `notes`, timestamps. Indexes on
  `wedding_id`, `budget_category_id`, `vendor_id`. **Actuals are vendor-derived iff `vendor_id` is
  set** — no separate source flag (the FK already encodes it).
- **Single-currency invariant (MVP):** all categories in a wedding share the wedding `currency` (items
  inherit it); never sum across differing currencies. Validate in mutations; multi-currency is future.
- Reference-only: `vendors` / `vendor_payments` (`21`) — never redefined here.
- Migration: create both tables; a seed step (or the `wedding.created` handler) inserts the seven
  default categories with `planned_minor = 0`.

## Validation (Zod)
- `moneyMinorSchema = z.number().int().nonnegative()` (shared money helper — minor units only; reject
  floats/negatives). `currencySchema = z.string().length(3)`.
- `budgetCategorySchema` (name, plannedMinor, currency, sortOrder).
- `budgetItemSchema` (name, plannedMinor, actualMinor, vendorId?, notes?). Cross-field rule: when
  `vendorId` is set, `actualMinor` is **server-derived** from vendor payments (ignore any client-
  supplied actual). Types via `z.infer`.

## Server layer (`features/budget/server/`)
- `queries.ts`:
  - `getBudgetOverview(weddingId)` — categories with their items + the rollups (planned/actual/
    remaining per category and total) computed by the **pure** `domain/budget-math.ts`. One query
    (join categories→items); no N+1.
  - `listBudgetItems({ weddingId, categoryId })`.
- `mutations.ts`: `createCategory`, `updateCategory`, `reorderCategories`, `deleteCategory`
  (cascades items); `createItem`, `updateItem`, `deleteItem`; `setItemActualFromVendor({ weddingId,
  vendorId })` — recomputes `actual_minor` for every item with that `vendor_id` from `vendor_payments`
  (sum of `status = 'paid'`). Pure data ops; same-wedding FK checks (`01 §7`). Vendor payments are
  guaranteed to be in `weddings.currency` by `21`'s validation; **assert** it on recompute so a
  foreign-currency amount can never land in a budget item's `actual_minor` (single-currency MVP, `01 §6`).
- `actions.ts` (pipeline `00 §1.1`): category/item CRUD actions authorize **`budget.manage`** →
  mutate → emit **`budget.updated`** → revalidate the budget cache/UI. `weddingId` resolved
  server-side; vendor-linked actuals reject client-supplied `actualMinor`.

## Events
- Emit: **`budget.updated`** (`00 §4`) after any planned/actual/structure change → analytics (`29`).
- Consume: **`vendor.payment_recorded`** (`00 §4`) — **idempotent** handler in
  `features/budget/events/vendor-payment-recorded.ts`: for the payment's `vendorId`, run
  `setItemActualFromVendor` (recompute from the full paid set — naturally idempotent, retry-safe; no
  blind increment), then emit `budget.updated`. **Chosen approach: actuals are *recomputed* from
  `vendor_payments` as source of truth**, not accumulated — replaying the event yields the same
  `actual_minor`. Items with no `vendor_id` (manual actuals) are untouched by this handler.

## Background jobs
- No dedicated queue: the `vendor.payment_recorded` handler runs on the `events` queue (`00 §5`).
  Recompute is a cheap aggregate (sum of one vendor's paid payments), safe to retry. Idempotency key:
  the handler is naturally idempotent (recompute-from-source); BullMQ retry/backoff applies.

## Caching
- `cache:analytics:<weddingId>:budgetStatus` is owned by `29` but **invalidated here** on
  `budget.updated` (write paths: every category/item mutation + the vendor-payment handler). The
  budget overview page itself reads authority data (small per wedding); cache only the analytics
  aggregate. Every key has a TTL (`00 §5`); cold cache recomputes identically.

## Routes & UI
- `/(app)/weddings/[weddingId]/budget` — **server component**: categories as sections, each with its
  items table (planned / actual / remaining), category subtotals, and a grand-total summary bar
  (total planned / total paid / total remaining, with an over-budget indicator). `'use client'` only
  for the add/edit dialogs and the inline amount inputs (money input that stores minor units).
- Vendor-linked items show actual as read-only with a "from vendor payments" affordance and a link to
  the vendor (`21`).
- States: empty (seeded categories, zeroed → CTA to set planned), loading (skeleton), error (typed),
  over-budget (remaining < 0 shown with text + icon, not color alone).

## i18n
- Namespace `budget.*`. Category default names, column headers, statuses, and "remaining / over
  budget" phrasing localized; **money formatted at render** via the i18n formatter (minor units +
  currency → locale string). No hard-coded strings; layout survives longer translations.

## Security & authorization
- Every query/action authorizes **`budget.manage`**; `weddingId` server-resolved (`withWeddingAccess`).
  Guests have **no** budget access (not in `00 §2`).
- `vendorId`, `categoryId`, `itemId` in any input are **attacker-controlled** — re-check each belongs
  to the caller's wedding before use (`01 §7`); a vendor link can only target a vendor in the same
  wedding.
- Never leak internal/SQL/3rd-party errors; financial figures only to authorized members.

## Accessibility
- Tables are semantic (`<table>`, header `scope`); amount inputs have real `<label>`s with currency
  context; reorder has a keyboard path (not drag-only) and announces order changes; over-budget
  conveyed with text+icon (not color alone); totals announced on update (`aria-live`); AA contrast.

## Performance
- One join query for the overview (categories + items), rollups computed in-memory by the pure math
  module — no per-category round-trips, no N+1. Indexed by `wedding_id` / `budget_category_id` /
  `vendor_id`. Vendor-payment recompute is O(payments for that vendor).

## Testing
- **Unit (highest priority — money math):** `domain/budget-math.ts` against fixtures — `remaining =
  planned − actual`; per-category and grand-total rollups; over-budget (negative remaining) flagged;
  **all arithmetic in minor units** (e.g. 12.50 RON = `1250`, never `12.5`); summing only matching
  currencies; empty category = 0; vendor-derived vs manual actuals composed correctly.
- **Idempotency:** replaying `vendor.payment_recorded` (and recording the same payment twice) yields
  the **same** `actual_minor` (recompute-from-source, not increment).
- **Integration:** record a vendor payment → linked item's actual + category/total rollups update →
  `budget.updated` invalidates the analytics aggregate; manual-actual edit path; deleting a category
  cascades items.
- **Authorization:** a guest cannot reach budget; a member of wedding A cannot read/mutate wedding B's
  budget; vendor link cannot cross weddings.

## Implementation steps
1. Implement `budget_categories` + `budget_items` tables; migration (incl. default-category seed on
   `wedding.created`).
2. Build + unit-test `domain/budget-math.ts` (rollups, remaining, over-budget, currency guard) FIRST.
3. Zod schemas (money/currency helpers, category, item) + the vendor-link cross-field rule.
4. Queries (`getBudgetOverview` single join + rollups, `listBudgetItems`) and mutations (CRUD,
   `setItemActualFromVendor`, same-wedding + single-currency checks).
5. Actions (authorize `budget.manage` → mutate → emit `budget.updated`) + the idempotent
   `vendor.payment_recorded` handler (recompute from `vendor_payments`).
6. Cache invalidation of `cache:analytics:<weddingId>:budgetStatus` on `budget.updated`.
7. UI: categories/items with planned/actual/remaining, totals bar, vendor-linked read-only actuals,
   add/edit dialogs (minor-unit money inputs).
8. Tests (above).

## Definition of done
- Inherits `README.md §6`. Plus: seven default categories seeded; categories+items CRUD with reorder
  (keyboard-accessible); planned/actual/remaining per category and total; vendor-linked items derive
  actual from `vendor_payments`; `vendor.payment_recorded` handler is idempotent (recompute-from-
  source) and emits `budget.updated`; **all money is integer minor units + currency, arithmetic never
  floats, localized only at render**; budget math is unit-tested; cross-tenant + cross-wedding-vendor
  isolation proven.

## Out of scope / future
- Multi-currency budgets (FX), per-guest/per-plate cost roll-in from `17`, payment scheduling/reminders
  (vendor payments live in `21`), budget templates, AI budget suggestions (`30`), exportable budget
  reports (`33`).
