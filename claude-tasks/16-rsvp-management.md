# 16 — RSVP Management  (project-features.md #3)

> Goal: the guest-facing RSVP flow (accept/decline → per-person details → confirmation) and the
> couple's RSVP dashboard with live tallies and filters. This is the product's heart (milestone M2).

## Status & dependencies
- Phase 2 (spine). Depends on: `01-data-model.md` (owns `rsvps`; the grain + state machine + tally),
  `07` (guest magic-link sessions, CSRF, rate limit), `15` (guests/groups), `08`, `11`, `12`, `06`.
- Blocks: `17-menu` (selection happens during RSVP), `29-analytics`, `31-prediction`.
- Decisions gating: none locked open.

## Golden rules in focus
- Authorize on the server: a guest may only submit **their own** household's RSVP (`rsvp.submitOwn`).
- Compute counts via the shared tally module (`01 §5`) — never re-derive per view.
- Rate-limit RSVP submits (`04`); validate every field with Zod.

## User stories / acceptance scenarios
- As a **guest**, after opening my magic link I see two large buttons: **Accept** / **Decline**.
- On **Accept**, an RSVP form appears: for each person in my household I confirm attendance, set
  **adult/child**, **menu choice**, **dietary restrictions**; for the household I set
  **accommodation needed?**, **transport needed?**, and a **personal message**. I submit and see a
  confirmation. I can re-open my link and **edit** until RSVP closes.
- On **Decline**, all household members are marked not attending; I can leave a message; I see a
  confirmation.
- As a **couple/planner**, I see a dashboard: **total invited, confirmed, declined, pending,
  attendance %**, filterable **by family, by table, by status, by menu**.

## Data model (Drizzle)
- Owns `rsvps` exactly as frozen in `01 §3` (one per `guest_group_id`, status machine `01 §4`).
- Per-person responses update `guests` (`is_attending`, `age_band`, `menu_id`, `dietary`) — those
  columns belong to `15`/`01`; RSVP writes them transactionally with the `rsvps` row.
- The tally module `features/rsvp/domain/tally.ts` (pure) implements every formula in `01 §5`.

## Validation (Zod)
- `submitRsvpSchema`:
  ```ts
  {
    token: z.string(),                          // or resolved from the guest session
    decision: z.enum(['accept', 'decline']),
    message: z.string().max(1000).optional(),
    needsAccommodation: z.boolean().default(false),
    needsTransport: z.boolean().default(false),
    guests: z.array(z.object({                  // required when decision = accept
      guestId: z.string().uuid(),
      isAttending: z.boolean(),
      ageBand: ageBandSchema,                   // adult | child
      menuId: z.string().uuid().nullable(),
      dietary: z.string().max(300).optional(),
    })).optional(),
  }
  ```
- Cross-field rule: `accept` ⇒ ≥1 attending guest; `decline` ⇒ guests array ignored, all set false
  (`01 §4`). Every `guestId`/`menuId` must belong to the **same wedding and the caller's group**
  (re-checked server-side — ids are attacker-controlled).

## Server layer (`features/rsvp/server/`)
- `queries.ts`:
  - `getRsvpForGroup({ weddingId, guestGroupId })` — the guest's current state to render the form.
  - `getRsvpStats(weddingId)` — read-through cache (`cache:rsvp-stats`) computed via the tally module.
  - `listRsvps({ weddingId, filters, cursor })` — couple dashboard rows, filterable/paginated.
- `mutations.ts`: `recordRsvp(...)` — transaction: upsert `rsvps` (status, message, needs*,
  `responded_at`), update each `guests` row, enforce the state machine + same-group/same-wedding
  invariants. Returns the data for the event.
- `actions.ts`:
  - `submitRsvpAction` (guest pipeline `00 §1.1`): validate → `authorizeGuest` (resolve session →
    weddingId + group; **rate-limited** `rsvpSubmit`) → `recordRsvp` → emit `rsvp.submitted` (first)
    or `rsvp.updated` → revalidate `rsvpStats` + public site fragments.
  - Couple-side `reopenRsvpAction({ weddingId, guestGroupId })` (authorize `rsvp.viewAll` + manage)
    → back to `pending` (`01 §4`).

## Events
- Emit: `rsvp.submitted`, `rsvp.updated` (`00 §4`).
- Consume (handlers): invalidate `cache:rsvp-stats` + `cache:menu-summary` + analytics keys; enqueue
  analytics rollup (`29`) and prediction refresh (`31`). All idempotent.

## Caching
- `cache:rsvp-stats:<weddingId>` and `cache:menu-summary:<weddingId>` (TTL minutes), invalidated on
  every `rsvp.*` and `guest.*`/`menu.*` write. The couple dashboard reads the cached stats + a live
  paginated list.

## Routes & UI
- Guest: `/(public)/[weddingSlug]/rsvp` (reached from `/i/[token]`): Accept/Decline (large,
  keyboard-focusable buttons) → progressive form (one block per household member) → confirmation.
  Client component only for the interactive form; the shell is server-rendered. Editable on return.
- Couple: `/(app)/weddings/[weddingId]/rsvp` — server component: KPI cards (invited/confirmed/
  declined/pending/attendance %) + filterable, paginated list. Filters drive server queries.
- States: pre-response, accepted-summary, declined-summary; dashboard loading/empty/error.

## i18n
- Namespace `rsvp.*`. All labels/questions/statuses/confirmations localized (guest sees the wedding
  locale by default). Dietary free-text preserved as entered.

## Security & authorization
- Guests: `rsvp.submitOwn` only — a guest **cannot** read or modify another household's RSVP or any
  management view; the session's group/wedding is the hard scope (`01 §1`). Submits rate-limited.
- Couple/planner: `rsvp.viewAll` for the dashboard; `weddingId` server-resolved.
- No internal errors leak to guests; CSRF on submit.

## Accessibility
- Accept/Decline are real buttons with clear focus; the form has a `<label>` per control; errors are
  associated + `aria-live`; focus moves to the confirmation heading after submit; the per-person
  repeater is navigable and announced; status pills use text+icon, not color alone.

## Performance
- Dashboard reads cached stats (no full scan per view); list is keyset-paginated and indexed
  (`rsvps_status_idx`, `guests` indexes). Guest form fetched server-side; minimal client JS.

## Testing
- Unit (high priority — attendance math): the tally module against `01 §5` for every metric,
  including pending = no-row, mixed adult/child, declined sets all false, unassigned menu bucket.
- Integration: magic-link → accept with per-person menu/dietary → counts update; decline path;
  edit-on-return; reopen; `rsvp.submitted` fans out and invalidates caches.
- Authorization: guest A cannot submit/read guest B's RSVP or the dashboard; rate limit trips.

## Implementation steps
1. Implement `rsvps` (with `01`) + the state machine guards in `recordRsvp`.
2. Build + unit-test the tally module (`01 §5`) FIRST — everything downstream depends on it.
3. Zod `submitRsvpSchema` + cross-field/ownership validation.
4. Queries (`getRsvpForGroup`, cached `getRsvpStats`, `listRsvps`) + `recordRsvp` mutation (txn).
5. `submitRsvpAction` (guest, rate-limited) + `reopenRsvpAction` + events + cache invalidation.
6. Guest RSVP UI (Accept/Decline → per-person form → confirmation, editable).
7. Couple RSVP dashboard (KPIs + filters + pagination).
8. Tests (above).

## Definition of done
- Inherits `README.md §6`. Plus: the household→per-person flow matches `01 §3/§4`; tally module is
  unit-tested against `01 §5`; dashboard shows invited/confirmed/declined/pending/attendance% with
  all four filters; guests can edit until close and cannot touch other households; submits
  rate-limited; caches invalidate on every change.

## Out of scope / future
- Plus-one self-add, song requests, multi-event RSVP (ceremony vs party) — `33`. Menu *definitions*
  live in `17`; this file only consumes `menuId` selection.
