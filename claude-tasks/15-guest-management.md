# 15 — Guest Management  (project-features.md #4)

> Goal: the **keystone** feature — manage `guest_groups` (households/invitation units) and `guests`
> (individuals), with Excel/CSV import and Excel/PDF export. RSVP, menu, seating, accommodation,
> analytics, and predictions all read this data.

## Status & dependencies
- Phase 2 (spine). Depends on: `01-data-model.md` (owns `guest_groups` + `guests`), `08` (tenancy),
  `10-media-and-storage.md` (export files), `05`/`06` (import/export jobs + events), `11`, `12`.
- Blocks: `16-rsvp`, `17-menu`, `20-tables`, `22-accommodation`, `29-analytics`, `31-prediction`.
- Decisions gating: none locked open.

## Golden rules in focus
- Everything scoped to `weddingId`, gated by `guest.manage` (`00 §2`).
- Heavy import/export → **background jobs**, never inline.
- Validate every row at the boundary with Zod; model the household↔person grain exactly as `01 §3`.

## User stories / acceptance scenarios
- As a couple/planner, I can add a **guest group** ("Familia Popescu") and add individuals to it
  (adults/children), with phone/email/notes, and mark the primary contact.
- I can edit/delete guests and groups; deleting a group cascades to its guests + rsvp (`01 §7`).
- I can see the guest list with: first/last name, phone, email, **family group**, **table**,
  **menu choice**, **RSVP status**, notes — filterable and paginated.
- I can **import** guests from **Excel or CSV**, preview/validate, fix errors, and commit.
- I can **export** the guest list to **Excel** (full data) or **PDF** (printable).
- Each group has an `invitation_code` used by its magic link (`07`/`19`).

## Data model (Drizzle)
- Owns `guest_groups` and `guests` exactly as frozen in `01 §3` (columns, indexes, FKs, cascade).
- Reference-only: `tables` (`20`), `menus` (`17`), `rsvps` (`16`) — `guests.table_id`/`menu_id` are
  set by those features; the list joins them for display.
- Derived counts come from the shared tally module (`01 §5`), not ad-hoc queries.

## Validation (Zod)
- `guestSchema` (firstName, lastName, phone?, email?, ageBand, isPrimaryContact, dietary?, notes?).
- `guestGroupSchema` (label, primaryContact*, invitedHeadcount?, notes?).
- `importRowSchema` — one spreadsheet row → normalized fields; lenient parsing + collected errors
  (not fail-fast) so the user gets a full error report.
- Phone normalized to E.164 (ro default +40); email lowercased; names trimmed.

## Server layer (`features/guests/server/`)
- `queries.ts`:
  - `listGuests({ weddingId, filters, cursor })` — keyset-paginated; filters by family group, table,
    status, menu; joins display fields; no N+1.
  - `getGuestGroup({ weddingId, groupId })`, `countGuests(weddingId)`.
- `mutations.ts`: `addGuestGroup`, `addGuest`, `updateGuest`, `moveGuestToGroup`, `deleteGuest`,
  `deleteGuestGroup` (transactional; same-wedding FK checks `01 §7`); `bulkInsertGuests` (used by import).
- `actions.ts`:
  - `addGuestAction`/`updateGuestAction`/`deleteGuestAction`/group equivalents (authorize
    `guest.manage` → mutate → emit `guest.added`/`guest.updated` → invalidate rsvp-stats cache).
  - `startGuestImportAction` — validates the uploaded file ref (`10`), enqueues an import job.
  - `requestGuestExportAction({ weddingId, format })` — enqueues an export job; returns a job handle.

## Events
- Emit: `guest.added`, `guest.updated`, `guest.imported` (`00 §4`).
- Consume: handlers invalidate `cache:rsvp-stats` / `cache:menu-summary` (counts changed).

## Background jobs
- **Import** (`maintenance` or a dedicated `imports` flow on `media`/`analytics` — use `media` for the
  file read, then a parse step): download file (`10`) → parse Excel/CSV (e.g. `xlsx`/`papaparse`) →
  validate each row (`importRowSchema`) → **dedupe** (by phone/email within the wedding) → group by
  family → `bulkInsertGuests` in a transaction → emit `guest.imported` → produce an **import report**
  (created/updated/skipped/errors) the UI can show. Idempotent per uploaded file (dedupe + a job key).
- **Export** (`media` queue): build Excel (full columns) or PDF (printable list, grouped by
  family/table) → store via `10` → mark ready → notify. Never block the request.

## Caching
- The guest list itself is authority data (not cached). Counts feed `cache:rsvp-stats` /
  `cache:menu-summary`; guest writes invalidate those keys.

## Routes & UI
- `/(app)/weddings/[weddingId]/guests` — server component; the list (server-paginated table),
  filters, add/edit (client forms in a dialog), import wizard, export menu.
- Import wizard: upload → server validates + previews (job) → show errors per row → confirm commit.
- States: empty (CTA to add/import), loading (skeleton rows), error (typed), import-in-progress
  (poll/refresh the job handle), export-ready (download link).

## i18n
- Namespace `guests.*`. Column headers, statuses, import error messages all localized. Export files
  localized (headers in the wedding/user locale). Romanian-aware name/diacritic handling.

## Security & authorization
- Every query/action authorizes `guest.manage`; `weddingId` resolved server-side (`withWeddingAccess`).
- Imports: validate file type/size server-side (`10`); never trust client MIME; cap row count;
  rate-limit import starts. PII (phone/email) — don't leak across tenants; redact in logs (`13`).

## Accessibility
- The table is semantic (`<table>`, headers, scope); filters are labeled; row actions keyboard-reachable;
  import errors announced (`aria-live`) and associated to the offending field/row; bulk actions have
  accessible names.

## Performance
- Keyset pagination; indexed by `wedding_id` (+ group/table/menu/status). Import/export are jobs.
  Avoid loading the whole list to render counts (use the tally module / cached stats).

## Testing
- Unit: `importRowSchema` normalization (phone E.164, email lowercase, name trim); dedupe logic;
  family grouping.
- Integration: import a sample Excel + CSV → correct groups/guests + error report; export round-trip;
  delete-group cascade; cross-tenant isolation (cannot list/import into another wedding).
- Authorization: a guest principal cannot reach guest management.

## Implementation steps
1. Implement `guest_groups` + `guests` (with `01`); migration.
2. Zod schemas (guest/group/import row) + phone/email/name normalization helpers (+ unit tests).
3. Queries (keyset list with filters + joins) and mutations (CRUD, transactional, same-wedding checks).
4. Actions + events (CRUD, cache invalidation).
5. Import job (download→parse→validate→dedupe→group→bulk insert→report→`guest.imported`).
6. Export job (Excel + PDF via `10`).
7. UI: list + filters + add/edit dialogs + import wizard + export.
8. Tests (above).

## Definition of done
- Inherits `README.md §6`. Plus: CRUD on groups/guests; Excel **and** CSV import with a per-row error
  report and dedupe; Excel **and** PDF export via jobs; list filterable by family/table/status/menu
  and paginated; counts come from the shared tally module; cross-tenant isolation proven.

## Out of scope / future
- Guest messaging/chat, QR check-in (`33`). AI-assisted dedupe/normalization (could extend the import
  job later). Plus-one self-service (handled within RSVP `16` if enabled).
