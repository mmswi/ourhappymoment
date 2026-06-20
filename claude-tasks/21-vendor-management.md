# 21 — Vendor & Partner Management  (project-features.md #9)

> Goal: manage a wedding's vendors (photographer, DJ, florist, …), track each one's **finances**
> (contract value, payments, remaining balance, due dates, status), and store their **documents**
> (contract/invoice/receipt). Feeds budget actuals (`24`) and analytics (`29`).

## Status & dependencies
- Phase 4 (planning tools). Depends on: `00`, `01-data-model.md` (money = minor units + currency,
  `§6`), `08` (tenancy/`withWeddingAccess`), `10-media-and-storage.md` (document uploads/serving),
  `05`/`06` (jobs + events), `11`, `12`, `13`.
- **Blocks / feeds:** `24-budget-planner` (`budget_items.vendor_id` links actuals to vendor
  payments — `00 §3`; **24 owns the budget tables, not this file**) and `29-analytics`
  ("vendor payments remaining" KPI).
- Decisions gating: none — all locked. (Uploads ride D4 = R2, behind `10`.)

## Golden rules in focus
- **Money is integer minor units + currency** (`01 §6`); never floats; all arithmetic in minor
  units; localize only at render (`11`). **Single-currency per wedding (MVP, `01 §6`):** vendor +
  payment `currency` must equal `weddings.currency`, so `24-budget` can safely pull actuals from
  payments. `summarizeByCurrency` stays as a forward-compat guard but yields **one** group in MVP —
  never sum across currencies.
- Everything scoped to `weddingId`, **member-only**, gated by `vendor.manage` / `vendor.viewFinancials`
  (`00 §2`). No guest scope, no public route.
- **Validate every boundary with Zod**; authorize on the server every time (ids in the URL are
  attacker-controlled).
- Heavy/external work (document scan/validate) is a **job** — handled by `10`'s `media` pipeline,
  never inline.

## User stories / acceptance scenarios
- As a couple/planner, I can add a **vendor** with a category (`vendor_category`, `00 §7`), name,
  contact person, phone, email, website, notes, and a **contract value** (+ currency).
- I can record **payments** against a vendor (advance / installment / final) with an amount, due
  date, and mark them paid; I see each payment's **status** (planned / paid / overdue).
- I can see, per vendor, the **remaining balance** (contract − paid) and, per wedding, totals
  (committed / paid / remaining / overdue) **broken down by currency**.
- I can **upload** a vendor's contract, invoice, or receipt, list them, and download them securely.
- A planner sees vendors across each wedding they manage (one wedding at a time; cross-wedding vendor
  reuse is CRM-tier, `32`).

## Data model (Drizzle) — `features/vendors/schema/`
Owns three tables (columns per `00 §3`). All carry `wedding_id` + index; `created_at`/`updated_at`.

- **`vendors`** — `category` (`vendorCategoryEnum`, `00 §7`), `name`, `contact_person`?, `phone`?,
  `email`?, `website`?, `contract_value_minor` (bigint, ≥0)?, `currency` (default `RON`), `notes`?.
  Index `(wedding_id)`.
- **`vendor_payments`** — `vendor_id` → `vendors.id` (`onDelete: cascade`), `kind`
  (`paymentKindEnum`: advance/installment/final), `amount_minor` (bigint, >0), `currency`,
  `due_date` (date)?, `paid_at` (timestamptz)?, `status` (`paymentStatusEnum`:
  planned/paid/overdue). Indexes `(wedding_id)`, `(vendor_id)`, `(wedding_id, status)`,
  `(wedding_id, due_date)` — for the summary + overdue sweep.
- **`vendor_documents`** — `vendor_id` → `vendors.id` (`onDelete: cascade`), `kind`
  (**`vendorDocumentKindEnum`** — see migration note), `storage_key`, `filename`, `content_type`,
  `size` (bigint), `uploaded_by` → `users.id`, plus processing fields written back by `10`
  (status/scan). Index `(vendor_id)`. Keys/serving owned by `10-media-and-storage.md §2/§6`.

**Migration notes.** Add enum **`vendor_document_kind` = `contract` · `invoice` · `receipt`** to
`00 §7` (`vendor_documents.kind` is in `00 §3` without a matching enum); all other enums exist.
`*_minor` are integers paired with `currency` (`01 §6`); validate
`payment.currency == vendor.currency == weddings.currency` in the mutation (single-currency MVP, `01 §6`).

## Validation (Zod) — `features/vendors/validation.ts`
- `vendorSchema` (category, name, contactPerson?, phone?, email?, website?, contractValueMinor?,
  currency, notes?); phone/email normalized like `15`.
- `vendorPaymentSchema` (vendorId, kind, amountMinor: int >0, currency, dueDate?, paidAt?).
- `vendorDocumentMetaSchema` (vendorId, kind, filename, contentType, size) — handed to `10`'s
  `/complete`. Types via `z.infer`. Money fields are `z.number().int()` (no floats).

## Server layer (`features/vendors/server/`)
- `queries.ts`: `listVendors({ weddingId, filters, cursor })` (keyset-paginated; joins each vendor's
  payment aggregate paid/remaining/overdue in **one grouped query — no N+1**);
  `getVendorFinancials({ weddingId, vendorId })`; `getWeddingVendorSummary(weddingId)` (totals
  **grouped by currency** via the domain module); `listVendorDocuments({ weddingId, vendorId })`
  (rows only; URLs signed on demand, `10 §6`).
- `mutations.ts` (pure ops, same-wedding FK checks `01 §7`): `addVendor`, `updateVendor`,
  `deleteVendor` (cascades payments+documents); `recordPayment`, `updatePayment`, `markPaymentPaid`
  (sets `paid_at`, `status='paid'`); `createVendorDocument` + `attachProcessedDocument` (both called
  by `10`, see Events); `deleteVendorDocument`.
- `actions.ts` (pipeline `00 §1.1`): `addVendorAction` / `updateVendorAction` / `deleteVendorAction`
  authorize **`vendor.manage`**. `recordPaymentAction` / `markPaymentPaidAction` authorize
  **`vendor.manage`** → mutate → **emit `vendor.payment_recorded`** → invalidate analytics keys.
  Financials loaders authorize **`vendor.viewFinancials`**. Document upload is **not** a new action:
  the client uses `10`'s `/api/uploads/sign` + `/complete` (`kind: 'vendor-document'`, authorizes
  `vendor.manage`); `/complete` calls **this feature's `createVendorDocument`**, which inserts the
  row **and emits `vendor.document_uploaded`** (so the emit is `21`'s code, per `00 §4`).

### Domain logic (pure) — `features/vendors/domain/financials.ts`
Mirror `features/rsvp/domain/tally.ts`. Single source of the money + status math, unit-tested:
- `remainingMinor(contractValueMinor, payments)` = `contractValueMinor − Σ amountMinor where paid`.
- `paymentStatusAt(payment, asOf)` — canonical: `paid` if `paid_at` set; else `overdue` if
  unpaid **and** `due_date < asOf`; else `planned`.
- `summarizeByCurrency(vendors, payments, asOf)` → `Map<currency, { committed, paid, remaining,
  overdue }>`. All in minor units.

> **Overdue is derived at read** (canonical) — a payment goes overdue without a write. The stored
> `status` is for display/filtering, reconciled by the optional sweep below; reads trust `paymentStatusAt`.

## Events (`features/vendors/events/`)
- **Emit:** `vendor.payment_recorded` (`00 §4`; on record/mark-paid) → handlers recompute budget
  actuals (`24`) + analytics (`29`). `vendor.document_uploaded` (`00 §4`) — emitted by **this
  feature's `createVendorDocument`**, which `10`'s shared `/complete` route calls (`10 §5`); `10`'s
  `media` worker then scans/validates and writes back via `attachProcessedDocument`.
- **Consume:** none owned here. (Budget/analytics handlers live in `24`/`29` and subscribe to
  `vendor.payment_recorded`.)

## Background jobs
- **Document processing:** none owned here — `10`'s `media` queue scans/validates vendor docs (no
  derivatives, `10 §4`).
- **Overdue reconcile (optional):** a `maintenance` repeatable job re-marks `planned` payments past
  `due_date` to `overdue` (idempotent). Reads don't depend on it (they derive via `paymentStatusAt`);
  it only keeps the stored `status` filter honest. If not built, reads are still correct.

## Caching
- Vendor lists, financials, and the summary are **authority data** (computed from Postgres on read,
  like `15`'s guest list) — not separately cached here.
- The "**vendor payments remaining**" KPI rides `cache:analytics:<weddingId>:<metric>` (`00 §5`),
  **invalidated on `vendor.payment_recorded`** by `29`'s handler. No dedicated vendor cache key
  exists in `00 §5`; if one is later wanted, **add it to `00 §5` first**, then use it.

## Routes & UI
- `/(app)/weddings/[weddingId]/vendors` — server component: vendor list (category, name, contact,
  contract value, paid, **remaining**, status), per-wedding **summary by currency**, and a vendor
  detail panel (payments table + documents). Add/edit vendor and record-payment are **client** forms
  in a dialog (live validation); the list/summary render on the server.
- Documents: upload via `10`'s signed flow; download via a server loader that re-authorizes then
  returns a short-lived signed URL (`10 §6`) — the app never streams bytes.
- States: empty (CTA to add a vendor), loading (skeleton rows), error (typed `13`), upload
  in-progress, document-ready.

## i18n
- Namespace `vendors.*`. Category labels (`vendor_category`), payment kinds/statuses, document kinds,
  column headers, money + dates all localized (`11`); money via the minor-units formatter. No
  hard-coded strings. Layout survives longer translations.

## Security & authorization
- Authorization matrix (capability × role): `vendor.manage` = newlywed `O` / planner `O` / guest `—`;
  `vendor.viewFinancials` = `O` / `O` / `—` (`00 §2`). Every query/action resolves `weddingId`
  server-side (`withWeddingAccess`) and re-checks membership — **no guest path**.
- Uploads ride `10`'s server-side type/size validation + `uploadInit` rate-limit + CSRF; member
  mutations need CSRF + authz (no public-rate-limit surface). Documents served only via signed,
  `authorize()`-gated URLs. No SQL/3rd-party/stack detail leaks (`13`).

## Accessibility
- Vendor + payments tables are semantic (`<table>`, header `scope`); every form control has a real
  `<label>`; record-payment errors associated + `aria-live`; status (planned/paid/overdue) conveyed
  with **text + icon, not color alone**; row actions keyboard-reachable; AA contrast.

## Performance
- Keyset pagination; indexes `(wedding_id)`, `(vendor_id)`, `(wedding_id, status)`,
  `(wedding_id, due_date)`. The list's payment aggregate is **one grouped query** (no N+1); the
  summary computes in the DB / one pass. Money math is integer-only.

## Testing
- **Unit (priority — the money + status math):** `financials.ts` — `remainingMinor` (no float
  drift); `paymentStatusAt` boundaries (**due today**, **due yesterday → overdue**,
  **paid-but-past-due → paid, not overdue**, no due date → planned);
  `summarizeByCurrency` keeps RON and EUR separate.
- **Integration:** record a payment → remaining drops → `vendor.payment_recorded` fans out;
  upload a document via `10` → row created + `vendor.document_uploaded` → write-back attaches it;
  delete-vendor cascades payments + documents; mixed-currency summary.
- **Authorization:** a guest cannot reach any vendor view/action; a member without
  `vendor.viewFinancials` cannot read financials; cross-tenant `vendorId`/`weddingId` is rejected.

## Implementation steps
1. Add `vendor_document_kind` to `00 §7`; implement the three schemas + migration + enums.
2. Zod schemas (vendor / payment / document meta) + normalization (+ unit tests).
3. `domain/financials.ts` (remaining, `paymentStatusAt`, `summarizeByCurrency`) **first**, with tests.
4. Queries (list-with-aggregate, vendor financials, summary-by-currency, document list) + mutations
   (CRUD, `recordPayment`/`markPaymentPaid`, `createVendorDocument`, `attachProcessedDocument`).
5. Actions + `vendor.payment_recorded` emission + analytics invalidation; wire `10`'s `/complete` →
   `createVendorDocument` (+ `vendor.document_uploaded`) and worker write-back → `attachProcessedDocument`.
6. (Optional) `maintenance` overdue-reconcile repeatable job.
7. UI: list + summary + detail (payments + documents); add/edit + record-payment dialogs; document
   upload (via `10`) + signed download loader. Then tests (above).

## Definition of done
- Inherits `README.md §6`. Plus: vendor CRUD + payments with **derived remaining balance** and
  planned/paid/overdue status; per-vendor and **per-wedding-per-currency** totals (committed / paid /
  remaining / overdue) computed by the unit-tested `financials.ts`; contract/invoice/receipt upload +
  secure signed download via `10`; `vendor.payment_recorded` emitted and consumed by `24`/`29`;
  all money in integer minor units, no floats; member-only, cross-tenant isolation proven.

## Out of scope / future
- Budget category/item tables and planned-vs-actual rollups → `24-budget-planner.md` (this file only
  exposes `vendor_id` + `vendor.payment_recorded`). Cross-wedding reusable vendor directory + revenue
  → `32-planner-crm.md` (`org_vendor_directory`). Real payment-rail / invoicing, vendor reminder
  campaigns, e-signatures → `33-future-backlog.md`.
