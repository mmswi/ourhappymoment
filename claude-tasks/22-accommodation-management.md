# 22 — Accommodation Management  (project-features.md #10)

> Goal: manage lodging (hotels / Airbnbs / guest houses / apartments) and their rooms, assign
> households (with per-guest override) to a room / apartment / whole property, track arrival &
> departure dates and occupancy, and show each guest their own accommodation details.

## Status & dependencies
- Phase 4. Depends on: `01-data-model.md` (guest/group grain; assignment default at **group**
  level per `01 §3` diagram), `15-guest-management.md` (`guest_groups`/`guests`), `16-rsvp` (reads
  `rsvps.needs_accommodation` → which households need lodging, `01 §5 accommodationRequests`),
  `08` (tenancy), `10` (report export), `11`, `12`. Feeds `29-analytics` (occupancy).
- Decisions gating: **D9 (maps provider)** gates an **embedded** map only. MVP ships a plain maps
  **link** built from `lat`/`lng` — no vendor. Do not pick Google here.

## Golden rules in focus
- `weddingId`-scoped; `accommodation.manage` to manage, `accommodation.viewOwn` for guests (`00 §2`).
- **Model invalid states out of existence:** a `room_assignment` targets a **group default XOR a
  single guest override** — never both (`01 §3` grain).
- Capacity/occupancy validated **server-side**; the client is not trusted.
- Authorize on the server: a guest sees only **their own** assignment, resolved from the session.

## User stories / acceptance scenarios
- As a couple/planner, I can add accommodation (**hotel / airbnb / guest_house / apartment**) with
  address, **maps location**, contact info, capacity, and check-in instructions; add **rooms**
  (name, capacity, notes).
- I can assign a **household** (default) to a **room**, an **apartment**, or a whole **hotel**, with
  **arrival/departure dates** and **occupancy**, and **override** a single guest individually.
- I see, per location, who is assigned and the **occupancy** (assigned vs capacity); the planner
  prevents over-capacity. I can see which households requested accommodation (from RSVP).
- As a **guest**, via my magic link I can open `/[weddingSlug]/accommodation` and see **my**
  accommodation: name, address, map link, check-in instructions, my dates — nothing else.

## Data model (Drizzle)
- Owns `accommodations`, `rooms`, `room_assignments` (`00 §3` registry). Enum `accommodation_type`
  (`hotel`/`airbnb`/`guest_house`/`apartment`, `00 §7`). Status enum reuses an assignment lifecycle
  (`planned`/`confirmed`/`cancelled`) — add to `00 §7` if a shared name is wanted; otherwise local.
- `accommodations`: `name`, `type`, `address`, `lat` (numeric, null), `lng` (numeric, null),
  `contact_name`/`contact_phone`/`contact_email`, `capacity` (integer, null), `check_in_instructions`.
- `rooms`: `accommodation_id` (FK, cascade), `name`, `capacity` (integer ≥ 1), `notes`.
- `room_assignments`: `accommodation_id` (FK), `room_id` (FK, **independently nullable** — null =
  whole property), **exactly one of** `guest_group_id` (default) **or** `guest_id` (override),
  `check_in` / `check_out` (**`date`**, calendar day — hotel nights are days, not instants; this is
  the deliberate exception to `01 §6` UTC-timestamp guidance), `occupancy` (integer ≥ 1), `status`.
  - DB **CHECK**: `((guest_group_id IS NOT NULL) <> (guest_id IS NOT NULL))` — XOR.
  - CHECK: `check_out >= check_in`.
  - Indexes: `wedding_id`, `accommodation_id`, `room_id`, `guest_group_id`, `guest_id`.
- Same-wedding invariant: `accommodation_id`/`room_id`/`guest_group_id`/`guest_id` must all belong
  to the caller's `weddingId` (enforced in the mutation; FK alone can't check tenancy).

## Validation (Zod)
- `accommodationSchema` (name, type, address?, lat?/lng?, contact*?, capacity? ≥ 1, checkInInstructions?).
- `roomSchema` (name, capacity ≥ 1, notes?).
- `assignRoomSchema` — **discriminated union** on target: `{ kind: 'group', guestGroupId }` |
  `{ kind: 'guest', guestId }`, plus `accommodationId`, `roomId` (nullable), `checkIn`, `checkOut`,
  `occupancy ≥ 1`, `status`. `.refine(checkOut >= checkIn)`. Mirrors the DB XOR so an invalid
  target can't be expressed.

## Server layer (`features/accommodation/server/`)
- `queries.ts`:
  - `listAccommodations(weddingId)` — properties + rooms + assignment counts in one batched read (no N+1).
  - `getOccupancyState(weddingId)` — per room/property: assigned occupancy vs capacity (uses the pure
    occupancy module below).
  - `listAccommodationRequests(weddingId)` — households with `rsvps.needs_accommodation = true`
    not yet assigned (joins `16`).
  - `getGuestAccommodation({ weddingId, guestId })` — the caller's **effective** assignment only.
- `domain/occupancy.ts` (pure, unit-tested): `roomOccupancy`, `propertyOccupancy`, `isWithinCapacity`,
  and the **effective-assignment resolver** (per-guest override wins; a guest covered by an override is
  **excluded from their group default's occupancy** — no double-count).
- `mutations.ts`: `createAccommodation`/`updateAccommodation`/`deleteAccommodation`,
  `createRoom`/`updateRoom`/`deleteRoom` (`onDelete: set null` on assignments so deleting a room
  doesn't delete the household), `assignRoom`/`updateAssignment`/`unassign` — **all validate capacity
  + same-wedding server-side** before write.
- `actions.ts` (pipeline `00 §1.1`): the above behind authorize `accommodation.manage` → mutate →
  emit `accommodation.assigned` (on assign/update) → revalidate. Guest read goes through a loader
  that authorizes `accommodation.viewOwn` against the guest session.

## Events
- Emit: `accommodation.assigned` after commit (`00 §4`); payload `{ weddingId, accommodationId,
  roomId?, occupancy, ... }` (typed in `06`; note it there if missing). Unassign/update recount via
  the **same** event — do not coin `accommodation.unassigned`.
- Consume: none here. Handler (in `29`/analytics) does the **occupancy recount**, idempotent.

## Background jobs
- No job for assignment itself — it's a normal inline mutation.
- **Occupancy recount** rides the `analytics` queue via the `accommodation.assigned` handler.
- **Report export** (optional, `media` queue): accommodation list per location + occupancy → Excel/PDF
  via `10`, localized. Never block the request.

## Caching
- Management views are **live authority data** (not cached), like `20`.
- Occupancy aggregate rides the existing `cache:analytics:<weddingId>:<metric>` key (`00 §5`),
  invalidated by the `accommodation.assigned` handler.
- **Trap:** never place a guest's personal accommodation on the shared
  `cache:wedding-site:<slug>` key — it is personalized and would leak one guest's lodging to another.
  Read it **fresh** under the guest session.

## Routes & UI
- `/(app)/weddings/[weddingId]/accommodation` — server component: properties list with rooms +
  per-location occupancy (assigned/capacity), an assignment panel (pick household **or** guest, room
  or whole property, dates, occupancy), and a "needs accommodation" list from RSVP. Client islands only
  for the assignment form (live validation) — pushed leafward.
- `/(public)/[weddingSlug]/accommodation` — **guest session required** (purpose `info`/`all`,
  `00 §6`); resolves `guestId` from the session (never the URL); renders only the caller's effective
  assignment + a **maps link** from `lat`/`lng`. Near-static shell.
- States: empty (CTA to add accommodation), assigning (form), capacity-error (announced), guest:
  assigned vs "no accommodation yet".

## i18n
- Namespace `accommodation.*`. Types, statuses, labels, check-in instructions display, occupancy
  ("3/8"), capacity errors, the guest view — all localized. Dates formatted per locale at render
  (stored as calendar `date`). Map link label localized.

## Security & authorization
- Matrix: `accommodation.manage` → newlywed/planner (own weddings); `accommodation.viewOwn` → guest
  (self only). All mutations + the management loader authorize `accommodation.manage`; the guest loader
  authorizes `accommodation.viewOwn`. `weddingId` resolved server-side.
- **Assume every id/slug/token in the URL is attacker-controlled:** the guest's assignment is resolved
  from the **session's** `guest_id`, not any URL id; `accommodationId`/`roomId`/`guestGroupId`/`guestId`
  in assignment input are re-checked to belong to the caller's wedding.
- Rate-limit the public accommodation read (guest endpoint, `04`). No internal errors leak to guests.

## Accessibility
- Forms-and-tables a11y (not drag-drop): every input has a real `<label>`; the assignment table is
  semantic (`<table>`, header `scope`); a successful assign/over-capacity error is announced via
  `aria-live` (text, not color-only); occupancy and status use **text + icon**; the **maps link** has a
  descriptive accessible name (e.g. "Open Hotel Ramada in maps"); focus managed after assign. Tested
  keyboard-only + screen reader.

## Performance
- One batched read for properties+rooms+counts (no N+1); indexed by `wedding_id` (+ accommodation/room/
  group/guest). Occupancy from the pure module / cached aggregate, not per-row scans. Guest view is a
  small server-rendered page; assignment form is a lazy client island.

## Testing
- Unit (occupancy math — the sharp cases): `isWithinCapacity` blocks the over-capacity assignment;
  whole-property (room_id null) counts against `accommodations.capacity`; **effective-assignment
  resolver excludes a per-guest override from its group default's occupancy** (no double-count).
- Integration: assign household → occupancy updates + `accommodation.assigned` fans out to recount;
  per-guest override; deleting a room unassigns (not deletes) the household; the guest sees only their
  own assignment; cross-tenant isolation (cannot assign into / read another wedding).
- Authorization: a guest cannot reach management; guest A cannot read guest B's accommodation.

## Implementation steps
1. `accommodations` + `rooms` + `room_assignments` (with the XOR + date CHECKs); migration.
2. Zod schemas (incl. the discriminated-union `assignRoomSchema`).
3. `domain/occupancy.ts` pure module + the effective-assignment resolver (+ unit tests) **first**.
4. Queries (batched list, occupancy state, RSVP requests, guest view) + mutations (capacity +
   same-wedding validation).
5. Actions + `accommodation.assigned` emit; analytics recount handler.
6. Management UI (list + occupancy + assignment panel + needs-accommodation list).
7. Guest accommodation page (session-scoped, maps link).
8. Optional report export (`10`). Tests above.

## Definition of done
- Inherits `README.md §6`. Plus: CRUD on accommodations + rooms; household assignment with **per-guest
  override** and a **DB-enforced XOR**; arrival/departure dates + occupancy tracked; over-capacity
  blocked server-side; occupancy feeds analytics via `accommodation.assigned`; guests see **only** their
  own accommodation (session-resolved) with a maps link; cross-tenant isolation proven; the
  override-excluded-from-group-default invariant is unit-tested.

## Out of scope / future
- Transport logistics (`needs_transport` exists but lives elsewhere), real hotel **booking**/payment,
  per-night availability calendars, embedded interactive maps (gated on **D9**), floor maps — `33`.
