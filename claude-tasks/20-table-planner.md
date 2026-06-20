# 20 — Table Planner  (project-features.md #8)

> Goal: a visual seating planner (drag & drop) **with a full keyboard path**, seat-capacity
> validation, grouping help, and printable/exportable seating outputs.

## Status & dependencies
- Phase 4. Depends on: `15-guest-management.md` (`guests.table_id`/`seat_number`), `08`, `12`
  (a11y primitives + keyboard support), `10` (export), `11`. Reads RSVP status (`16`) to prioritize
  attending guests.
- Decisions gating: **D6** locked — server data + Server Actions; the planner may use a **feature-scoped**
  client store (small reducer/`zustand` local to this route), never an app-wide store.

## Golden rules in focus
- **Accessibility is non-negotiable here:** the drag-and-drop planner **must have a full keyboard
  path** (select guest → choose table/seat → move) and **announce changes** — drag-drop is an
  enhancement, not the only way. (CLAUDE.md, Accessibility.)
- `weddingId`-scoped; `table.manage`. Capacity validation server-side (the client is not trusted).
- Keep client state local to this feature; persist via Server Actions.

## User stories / acceptance scenarios
- As a couple/planner, I can create **tables** (round / rectangle / custom) with a **capacity** and a
  **kind** (regular / **couple** / **VIP**), position them on a canvas, and rename/delete them.
- I can assign guests to tables by **drag & drop** *or* entirely by **keyboard** (select a guest from
  the unseated list, pick a table, confirm) — every action is announced to screen readers.
- The planner **prevents over-capacity** seating (and warns), and can **suggest family grouping**
  (keep a `guest_group` together; couple/VIP tables).
- I can print a **seating chart**, and export a **guest seating list** and a **restaurant seating
  report**.

## Data model (Drizzle)
- Owns `tables` (`00` registry): `name`, `shape` (`round`/`rectangle`/`custom`), `capacity`,
  `kind` (`regular`/`couple`/`vip`), `position_x`, `position_y`, `rotation`, `notes`, `sort_order`.
- Assignment is `guests.table_id` (+ optional `seat_number`) — owned by `15`/`01`; this feature
  writes it. `onDelete: set null` so deleting a table unseats its guests (doesn't delete guests).

## Validation (Zod)
- `tableSchema` (name, shape, capacity ≥ 1, kind, position, rotation, notes?).
- `assignSeatSchema` (guestId, tableId|null, seatNumber?) — ids re-checked same-wedding server-side.
- `bulkAssignSchema` for moving a whole `guest_group` to a table.

## Server layer (`features/tables/server/`)
- `queries.ts`: `getSeatingPlan(weddingId)` (tables + seated guests + unseated attending guests in one
  batched read — no N+1), `getCapacityState(weddingId)` (per-table seated vs capacity).
- `mutations.ts`: `createTable`/`updateTable`/`deleteTable`/`moveTable`; `assignSeat`/`unassignSeat`/
  `assignGroupToTable` — **all validate capacity server-side** (`count(table) < capacity`, `01 §7`)
  and same-wedding membership of `guestId`/`tableId`.
- `actions.ts`: the above behind the pipeline (authorize `table.manage` → mutate → revalidate). Seat
  assignment is high-frequency: keep actions small; consider optimistic UI reconciled by server truth.

## Events
- Emit: none in `00 §4` currently (seating is internal). If analytics needs "seatedCount", compute on
  read or add an event to `00 §4` first.
- Consume: none. (May read `rsvp`/`guest` changes to refresh the unseated list — via revalidation.)

## Background jobs
- **Exports** (`media` queue): seating chart (printable layout), guest seating list (alphabetical +
  by table), restaurant seating report → Excel/PDF via `10`. Localized.

## Caching
- Live authority data; not cached. The plan is read fresh (indexed by `wedding_id`, `guests.table_id`).

## Routes & UI
- `/(app)/weddings/[weddingId]/tables` — the planner:
  - **Server component** loads the plan; an interactive **client island** renders the canvas + lists.
  - **Two coordinated affordances:** (1) pointer drag-drop (enhancement); (2) a fully keyboardable
    list+controls path: an "unseated guests" list, a table picker, "assign"/"move"/"unassign" buttons,
    all reachable by Tab/Arrow/Enter, with an `aria-live` region announcing "Ana Pop seated at Table 3,
    seat 2 (4/8)". Capacity shown per table; over-capacity blocked with an announced error.
  - Grouping suggestions: a control to seat an entire `guest_group` together; mark couple/VIP tables.
- Print view: a clean, paginated seating chart (CSS print styles). Export menu for the reports.
- States: empty (no tables → CTA), unsaved-move (optimistic) reconciled, capacity-error, export-ready.

## i18n
- Namespace `tables.*`. Announcements, labels, capacity messages localized; reports localized.

## Security & authorization
- `table.manage` for all mutations; `weddingId` server-resolved; capacity + same-wedding checks
  server-side (never trust client positions/ids). Guests have **no** access to the planner.

## Accessibility (the headline requirement — must pass before "done")
- Full keyboard path for select→assign→move→unassign; visible focus; every change announced via
  `aria-live`; drag-drop has keyboard-equivalent controls; table/seat semantics exposed; reduced-motion
  honored for any canvas animation; tested keyboard-only **and** with a screen reader.

## Performance
- One batched read for the whole plan; optimistic local updates with server reconciliation; the canvas
  is a lazy-loaded client island (`next/dynamic`) so it doesn't bloat other routes' bundles.

## Testing
- Unit: capacity validation (block the (capacity+1)-th seat); group-assignment fits/doesn't-fit;
  same-wedding id checks.
- Integration: assign/move/unassign persists; deleting a table unseats (not deletes) guests; export
  round-trip; cross-tenant isolation.
- **A11y test:** automated checks + a documented keyboard-only pass (no pointer) completing a full
  seating; SR announcements verified.

## Implementation steps
1. `tables` table + migration; `getSeatingPlan`/`getCapacityState` batched queries.
2. Mutations with server-side capacity + same-wedding validation (+ unit tests).
3. Actions (table CRUD, seat assign/move/unassign, group assign).
4. The planner UI: server shell + client island; **build the keyboard path first**, then layer
   drag-drop on top; wire `aria-live` announcements.
5. Grouping suggestions + couple/VIP marking.
6. Export jobs (chart, guest list, restaurant report) via `10`; print styles.
7. Tests incl. the keyboard-only/SR a11y pass.

## Definition of done
- Inherits `README.md §6`. Plus: tables CRUD with shapes/kinds/capacity; assignment by **both** drag
  and **full keyboard** with announcements; over-capacity blocked server-side; family grouping +
  couple/VIP; printable chart + guest seating list + restaurant report; client state stays
  feature-local; the keyboard-only + SR pass is documented as passing.

## Out of scope / future
- AI seating recommendations (`33`), per-seat place cards, multi-room floor plans, relationship/
  conflict constraints (who-not-next-to-whom) — future.
