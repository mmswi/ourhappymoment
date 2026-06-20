# 28 — Venue Discovery  (project-features.md #6)

> Goal: a **cross-tenant** venue directory couples browse to find restaurants, halls, gardens, and
> hotels, with map/location context, search filters, and a wedding-scoped "saved venues" shortlist
> for comparing favorites and adding notes.

> **⚠️ Tenancy exception — read first.** This is the **one** feature that owns a **GLOBAL,
> cross-tenant** table: `venues` has **no `wedding_id`** and is **not** tenant data. Directory *reads*
> are allowed to **any authenticated user** (no membership check). Only `saved_venues` (the
> wedding-scoped join) follows the usual `weddingId` + RBAC rules. The asymmetric read/write model
> (see "Security & authorization") is the crux of this file.

> **Open decision (D9, README §7):** the **Maps/Places provider** (Google vs alternative) + **API
> budget** are **not yet chosen**. Build against a typed `MapsProvider` interface; **degrade to static
> map / Google-link fallbacks** when unset. Do **not** hard-code a vendor or call an SDK directly.

## Status & dependencies
- Phase 6 (discovery). Depends on: `00` (names: `venues`, `saved_venues`, `venue.save`), `01` (only
  for `weddings` FK on `saved_venues`; `venues` is **not** in the frozen model), `07`/`08` (auth +
  membership for the save path), `04` (cache + rate limit), `11`, `12`, `13`.
- Blocks: nothing. (`22-accommodation` is independent; a saved venue is **not** auto-linked there.)
- Decisions gating: **D9 open** (Maps/Places provider + budget) → built behind `MapsProvider`.

## Golden rules in focus
- **Authorize on the server, every time** — but here authorization is **asymmetric**: directory read
  = "is the principal authenticated?"; save/note/compare = "is the principal a member of *this*
  `weddingId`?" (`venue.save`, `00 §2`). Never let a guest principal reach either path.
- **Everything scoped to `weddingId`** holds for `saved_venues` only; `venues` is the documented
  exception — say so in code comments so the next engineer doesn't "fix" it by adding `wedding_id`.
- **External/slow work goes to a job** — Maps geocoding and nearby-place lookups are external; cache
  them and/or resolve in the worker. Never call the Maps provider inline on a hot request.
- Validate every boundary with Zod; **paginate** the directory.

## User stories / acceptance scenarios
- As a **newlywed/planner**, I can browse the venue directory (restaurants, wedding venues, event
  halls, gardens, hotels) and **filter by city, capacity, price range, indoor/outdoor, rating**, with
  pagination.
- I can open a venue to see its **location on a map**, **directions**, and **nearby hotels/parking**.
- I can **save** a venue to one of my weddings as a favorite, **add notes** to it, and **compare** my
  saved venues side by side (capacity, price band, indoor/outdoor, rating, my notes).
- I can **remove** a saved venue.
- (Catalog curation is admin/seeding — see "Out of scope".)

## Data model (Drizzle)
Owns two tables (`00 §3` "Discovery"). **`venues` is global; `saved_venues` is wedding-scoped.**

```ts
// features/venue-discovery/schema/venues.ts  — GLOBAL CATALOG. No wedding_id. NOT tenant data.
export const venues = pgTable('venues', {
  id, name, type: venueTypeEnum, city, address,
  lat: doublePrecision, lng: doublePrecision,
  capacityMin: integer, capacityMax: integer,
  priceBand: venuePriceBandEnum,                    // budget|moderate|premium|luxury
  isIndoor: boolean.default(false), isOutdoor: boolean.default(false),
  rating: integer,                                  // 0–500 (= 0.0–5.0 ×100); integer, no floats
  createdAt, updatedAt,
}, (t) => ({
  byCity:     index('venues_city_idx').on(t.city),               // primary filter
  byCapacity: index('venues_capacity_idx').on(t.capacityMin, t.capacityMax),
  byFlags:    index('venues_flags_idx').on(t.priceBand, t.isIndoor, t.isOutdoor),
}))   // NB: intentionally NO wedding_id — the documented tenancy exception.

// features/venue-discovery/schema/saved-venues.ts — wedding-scoped join (the only tenant table here)
export const savedVenues = pgTable('saved_venues', {
  id,
  weddingId: uuid.references(weddings.id, onDelete: 'cascade'),
  venueId:   uuid.references(venues.id, onDelete: 'cascade'),
  notes: text, savedBy: uuid.references(users.id), createdAt, updatedAt,
}, (t) => ({
  byWedding: index('saved_venues_wedding_idx').on(t.weddingId),               // tenant index (01 §7)
  uniqSave:  uniqueIndex('saved_venues_unique').on(t.weddingId, t.venueId),   // saved once per wedding
}))
```

- Columns are exactly as registered in `00 §3` ("Discovery"). `rating` is an **integer** (×100) to
  honor "no floats"; localize to "4.5★" at render. `venues` deliberately omits `wedding_id` (the
  tenancy exception — keep the code comment); `saved_venues` carries it + its index like any tenant table.
- **Migration notes:** create `venue_type` + `venue_price_band` pgEnums (`00 §7`); seed `venues` via a
  separate idempotent seed script (not a user mutation) — see "Out of scope".

## Validation (Zod)
- `venueFiltersSchema`: `{ city?: string, capacityFor?: int (>0), priceBand?: venuePriceBandEnum,
  isIndoor?: boolean, isOutdoor?: boolean, minRating?: int 0–500, cursor?: string }`. `capacityFor`
  is the party size → matches rows where `capacity_min ≤ capacityFor ≤ capacity_max` (nulls open-ended).
- `saveVenueSchema`: `{ weddingId: uuid, venueId: uuid, notes?: string.max(2000) }`.
- `updateSavedVenueSchema`: `{ weddingId: uuid, savedVenueId: uuid, notes: string.max(2000) }`.
- Types via `z.infer`. Filter values are clamped server-side (no unbounded `minRating`, capped page size).

## Server layer (`features/venue-discovery/server/`)
- `queries.ts`:
  - `searchVenues({ filters, cursor })` — **no `weddingId`** (global read); keyset-paginated; applies
    the filter predicates above on indexed columns; returns `VenueCardDto[]` + next cursor. The
    deliberate exception to "every query filters by `weddingId`."
  - `getVenue(venueId)` — single venue + (cached) map context (static map URL, directions URL, nearby).
  - `listSavedVenues(weddingId)` — the wedding's shortlist (joins `venues` for compare fields + notes).
- `mutations.ts` (pure data ops): `saveVenue`, `updateSavedVenueNotes`, `removeSavedVenue` — each
  scoped to `weddingId`; `saveVenue` relies on the unique `(weddingId, venueId)` index (idempotent save).
- `actions.ts`:
  - `saveVenueAction` / `updateSavedVenueNotesAction` / `removeSavedVenueAction` — pipeline `00 §1.1`:
    validate → **authorize `venue.save` on `weddingId`** (server-resolved) → mutate → revalidate the
    saved-venues UI. No domain event needed (lightweight, no fan-out).
  - `searchVenues`/`getVenue` are **read loaders**, not mutations: they require an **authenticated
    user** but make **no membership check and take no `weddingId`** (see authorization matrix).
- The `MapsProvider` interface (e.g. `features/venue-discovery/maps/provider.ts`): `staticMapUrl`,
  `directionsUrl`, `geocode`, `findNearby(kind: 'hotel' | 'parking')`. Real adapters land with D9 and
  run **only in the worker**; with no provider configured, the URL methods return public Google links
  and `findNearby` returns empty.

## Events
- Emits / consumes: **none.** Saving a favorite is not heavy/external/fan-out work, so per CLAUDE.md
  rule 9 it stays a plain mutation + cache revalidate — no event is registered in `00 §4` here.

## Background jobs
- No event-driven jobs. The only worker candidate is **Maps enrichment**: when a venue page needs
  geocoding / nearby hotels / parking and the value isn't cached, resolve it via `MapsProvider` in the
  worker (timeout + backoff), cache, and never block the request. With D9 unset this path is skipped.

## Caching
- `ourhappymoment:cache:venue-search:<filtersHash>` — paginated directory results (global, **not**
  per-wedding); TTL hours. Invalidated only when the catalog is re-seeded (admin), not on user writes.
- `ourhappymoment:cache:venue-map:<venueId>` — resolved static-map / directions / nearby payload from
  `MapsProvider`; TTL days (location data is stable). Keeps us inside the D9 API budget.
- `saved_venues` is small per wedding → read live (no cache); `*Action`s `revalidateTag` the
  saved-venues view. (Add `cacheTag.venueSearch`/`venueMap` to the `cacheTag.*` helper, `04`.)

## Routes & UI
- `/(app)/weddings/[weddingId]/venues` — the discovery surface, scoped to a wedding **for the save
  context** (which wedding am I shortlisting into?), even though the directory data itself is global.
  Server component: filter bar + paginated venue grid (`next/image` for venue photos) + a "Saved (N)"
  shortlist panel and a **compare** view of saved venues.
- Venue detail: location map (lazy `next/dynamic` client island only if an interactive map provider is
  active; otherwise a static map image + "Open in Maps"/"Directions" links), capacity/price/indoor-
  outdoor/rating, and **Save / Add notes** (client form, leafward).
- Filters drive **server** queries (no client-side filtering of a global dataset).
- States: loading (skeleton grid, Suspense), empty (no matches → relax-filters hint), error (typed,
  `13`), map-unavailable (D9 unset → static fallback, never a broken embed).

## i18n
- Namespace `venues.*`: filter labels (city/capacity/price/indoor-outdoor/rating), venue **type** and
  **price-band** enum labels, save/compare/notes UI, "open in maps"/"directions", empty/error copy.
  `rating` localized as a number; city/address are catalog data shown as stored. ro + en.

## Security & authorization
- **The asymmetric model (this feature's defining detail):**
  | Path | Principal required | `weddingId`? | Capability |
  |---|---|---|---|
  | `searchVenues` / `getVenue` (directory read) | any **authenticated user** | **no** | none (not tenant data) |
  | `saveVenue` / `updateSavedVenueNotes` / `removeSavedVenue` | **member of that wedding** | **yes** | `venue.save` (`00 §2`) |
- A **guest** principal (magic-link session) can reach **neither** path — discovery is an
  authenticated-user (newlywed/planner) tool, not a guest-facing surface.
- "Assume every id in the URL is attacker-controlled": for the save paths, re-resolve `weddingId`
  server-side and check `venue.save` membership; never trust the route's `weddingId`. `venueId` is a
  global id (a forged one simply 404s) — saving still requires membership on the **wedding**.
- **Rate-limit** directory search and Maps lookups (`ourhappymoment:ratelimit:venue-search:<userId>`)
  to protect the DB and the D9 API budget; rate-limit save writes too.
- The `MapsProvider` API key is a server/worker secret (env, `lib/env.ts`); never shipped to the
  client. Map embeds use signed/static URLs, not the raw key.

## Accessibility
- Filter bar: every control has a real `<label>`; results update is announced (`aria-live`) with the
  match count. Venue cards are reachable/operable by keyboard; rating uses **text + icon**, not color
  alone; indoor/outdoor shown as labeled chips, not color swatches.
- Map island honors `prefers-reduced-motion` (no autoplay pan/zoom); the static fallback has alt text
  and a real "Directions" link so location is never map-only. Compare view is a semantic `<table>`.

## Performance
- Keyset pagination; queries hit `venues_city_idx` / `venues_capacity_idx` / `venues_flags_idx`. Global
  search results and map payloads are cached (above). Map is lazy-loaded (`next/dynamic`) so the heavy
  embed JS never enters the directory bundle. `next/image` for venue photos with responsive sizes.
- No N+1 in the compare/shortlist view (one join `saved_venues → venues`).

## Testing
- Unit: `venueFiltersSchema` → SQL predicate mapping, esp. the `capacityFor ∈ [capacity_min,
  capacity_max]` range with open-ended nulls, and `rating ×100` round-trip / formatting.
- Integration: search returns paginated global results filtered by each facet; save → appears in the
  wedding's shortlist; the unique index makes a duplicate save idempotent; notes update; remove works;
  `MapsProvider` **unset** → static fallbacks render (no throw).
- Authorization (the headline tests): (a) an authenticated user **can** browse the directory **without**
  membership in any wedding; (b) a user who is **not** a member of wedding W **cannot** save into W;
  (c) a **guest** principal cannot reach search or save.

## Implementation steps
1. Add `venue_type` + `venue_price_band` enums to `00 §7`; create `venues` (global, commented as the
   tenancy exception) + `saved_venues` tables; migration.
2. Zod schemas (filters, save, update-notes) + the `capacityFor` range + clamping helpers (+ unit tests).
3. `MapsProvider` interface + the no-provider **fallback** adapter (static/link URLs, empty nearby).
4. Queries: `searchVenues` (global, keyset, filtered), `getVenue` (+ cached map context),
   `listSavedVenues`. Mutations: save / update-notes / remove (idempotent via unique index).
5. Actions: save/update/remove (authorize `venue.save`, revalidate) + the authenticated-only read
   loaders. Wire caching + rate limits.
6. UI: filter bar + paginated grid + venue detail (map island or static fallback) + shortlist + compare.
7. Tests (above), with the asymmetric-authorization cases as the priority.

## Definition of done
- Inherits `README.md §6` — **with one explicit, reviewed exception:** the §6 "every query filters by
  `weddingId`" / "no cross-tenant read" item **does not apply to `venues`**, which is global by design;
  it **does** apply to `saved_venues`. This exception is called out in code comments and here.
- Plus: directory browsable by any authenticated user; filters (city/capacity/price/indoor-outdoor/
  rating) + pagination work off indexes; save/notes/compare/remove work and are gated by `venue.save`
  membership; a non-member cannot save into a wedding and a guest cannot reach the feature (tests
  prove both); Maps runs behind `MapsProvider` and degrades to static links when **D9** is unset;
  search + map results cached within budget.

## Out of scope / future
- **Catalog curation:** who seeds/owns the global `venues` directory is **out of MVP scope** —
  **assumption:** an internal admin/ops process (idempotent seed script + later an admin tool), **not**
  a user-facing CRUD. No public write path to `venues` ships here.
- **D9 resolution:** picking Google vs an alternative and writing the real `MapsProvider` adapter
  (interactive embeds, live nearby hotels/parking) is deferred until the provider + budget are chosen.
- Auto-linking a saved venue into `22-accommodation` or `21-vendors`, venue reviews/booking/inquiry
  messaging, and user-submitted venues → `33-future-backlog.md`.
