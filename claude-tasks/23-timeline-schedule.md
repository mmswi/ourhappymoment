# 23 — Timeline & Wedding-Day Schedule  (project-features.md #12)

> Goal: a schedule builder for the couple/planner to create and reorder timeline events
> (ceremony, welcome drinks, dinner, first dance, cake, bouquet toss, custom), surfaced as **two
> views** — a public **guest** timeline on the wedding website (`18`) and a full operational
> **planner** timeline including `planner_only` items.

## Status & dependencies
- Phase 4 (planning tools). Depends on: `00` (table/enum/capability/cache names), `01` (`§2`
  `weddings` FK; `§6` UTC storage + venue-local rendering), `08` (tenancy + `wedding.created` seeds an
  empty timeline), `18-wedding-website.md` (renders the public fragment), `04` (cache + cache tags),
  `11` (locale + time formatters), `12` (UI + a11y).
- Blocks: nothing hard; `18` consumes the public timeline; `29-analytics` may show event count.
- Decisions gating: none — all locked.

## Golden rules in focus
- Everything scoped to `weddingId`, gated by `timeline.manage` (writes) / `timeline.viewPublic`
  (reads) — `00 §2`.
- Authorize on the server every time; `visibility` decides what a guest is ever allowed to see —
  never filter `planner_only` rows in the client.
- Times stored UTC (`timestamptz`); localized only at render (`11`) in **venue-local time** — the
  wedding timezone per `01 §6` (MVP `Europe/Bucharest`). `time_of_day` is already wall-clock (no
  conversion). Model invalid states out of existence: an event is anchored *or* time-of-day, never both.

## User stories / acceptance scenarios
- As a couple/planner, I can **add** a timeline event with a title, a time (either a concrete
  date-time or just a time-of-day), an optional duration and description, a **kind** (`timeline_kind`),
  and a **visibility** (`public` / `planner_only`).
- I can **edit** and **delete** events, and **reorder** them — by drag **and** by keyboard.
- I can view the **planner timeline**: every event (incl. `planner_only`), ordered, with times shown
  in the venue's local timezone.
- As a **guest**, I see only the **public** events on the wedding website (`18`); `planner_only`
  events are never delivered to me.

## Data model (Drizzle)
- Owns `timeline_events` (`00 §3`): `wedding_id` (FK → `weddings`, `onDelete: cascade`, indexed),
  `title`, `starts_at` (`timestamptz`, nullable) **or** `time_of_day` (`time`, nullable),
  `duration_minutes` (integer, nullable), `description` (text, nullable), `kind` (`timeline_kind`
  enum, `00 §7`), `visibility` (`timeline_visibility` enum), `sort_order` (integer, not null), timestamps.
- `timeline_visibility` enum = `public` · `planner_only` (add to `00 §7`; see note below).
- **Anchor invariant:** exactly one of `starts_at` / `time_of_day` is set — CHECK constraint
  `(starts_at IS NULL) <> (time_of_day IS NULL)` + mutation guard; the TS type is a discriminated
  union so a half-set event can't be constructed.
- Indexes: `timeline_events_wedding_idx` on `wedding_id`; `timeline_events_order_idx` on
  `(wedding_id, visibility, sort_order)` (ordered reads + the public-view scan).
- Migration: create the enum + table; `wedding.created` (`08`) already seeds an empty timeline (no row).

## Validation (Zod)
- `timelineEventSchema` — discriminated on the time anchor so invalid combos can't parse:
  ```ts
  const anchored = z.object({ startsAt: z.coerce.date() })
  const timeOnly  = z.object({ timeOfDay: z.string().regex(/^\d{2}:\d{2}$/) })  // HH:mm, venue-local
  const timelineEventSchema = z.object({
    title: z.string().trim().min(1).max(160),
    durationMinutes: z.number().int().positive().max(1440).optional(),
    description: z.string().max(2000).optional(),
    kind: timelineKindSchema,                 // z.enum from 00 §7
    visibility: z.enum(['public', 'planner_only']).default('public'),
  }).and(z.union([anchored, timeOnly]))       // exactly one anchor
  ```
- `reorderTimelineSchema` — `{ orderedIds: z.array(z.string().uuid()).min(1) }`; the action checks
  the set equals the wedding's current event ids (no foreign/missing ids).
- `TimelineEventInput = z.infer<typeof timelineEventSchema>`.

## Server layer (`features/timeline/server/`)
- `queries.ts`:
  - `listTimelineForPlanner(weddingId)` — all events ordered by `sort_order` (planner view).
  - `getPublicTimeline(weddingId)` — read-through `cache:timeline:<weddingId>`; only
    `visibility = 'public'`, ordered; this is the DTO `18` renders.
- `mutations.ts`: `addTimelineEvent`, `updateTimelineEvent`, `deleteTimelineEvent`,
  `reorderTimeline({ weddingId, orderedIds })` — assign `sort_order` from array index in one
  transaction. Pure data ops; same-wedding checks; enforce the anchor invariant.
- `actions.ts` (pipeline `00 §1.1`, each authorizes `timeline.manage`, `weddingId` server-resolved):
  - `addTimelineEventAction` / `updateTimelineEventAction` / `deleteTimelineEventAction`.
  - `reorderTimelineAction` — validate ids belong to this wedding → `reorderTimeline`.
  - All four invalidate the timeline cache + tag (below). No `timeline.*` exists in `00 §4`, so writes
    invalidate cache directly (mirroring the guest-list pattern in `15`); if analytics later needs a
    signal, add `timeline.updated` to `00 §4` first — never emit an unregistered event.

## Events
- Emit: none (no `timeline.*` in `00 §4`; writes invalidate cache directly).
- Consume: `wedding.created` already seeds an **empty** timeline in `08`; this feature adds no handler.

## Background jobs
- None. Building/reordering a handful of events is fast and synchronous — no external/fan-out work
  (golden rule 9 satisfied trivially).

## Caching
- `cache:timeline:<weddingId>` (`00 §5`, TTL hours) holds the **public** timeline DTO that `18` reads.
  Every write path (add/update/delete/reorder) invalidates this key **and**
  `revalidateTag(cacheTag.timeline(weddingId))` so the Next public fragment regenerates. Planner view
  reads Postgres directly (authority data, not cached).
- If `18` inlines the timeline into `cache:wedding-site:<slug>` rather than fetching the tagged
  fragment, that key must also be invalidated on these writes — coordinate with `18`.

## Routes & UI
- `/(app)/weddings/[weddingId]/timeline` — server component: the planner builder. The ordered list
  is server-rendered; only the reorder/edit controls are a small `'use client'` leaf.
- Public guest view is **not a route here** — `18` renders `getPublicTimeline(weddingId)` as a
  section of `/(public)/[weddingSlug]`.
- States: empty (CTA "Add first event"), loading (skeleton list), error (typed `ActionResult`),
  success (optimistic reorder confirmed server-side). Inline add/edit in a dialog.

## i18n
- Namespace `timeline.*` (`11 §2`). Labels, the kind names (`ceremony` … `custom`), visibility
  labels, and validation messages are catalog keys (ro + en). The seven enum kinds map to localized
  display names; `custom` uses the user's free-text `title`. Times rendered via the `11` formatters
  in venue-local time; durations as localized "{n} min".

## Security & authorization
- Matrix (capability × role): `timeline.manage` → newlywed **O**, planner **O**, guest **—**;
  `timeline.viewPublic` → newlywed/planner **O**, guest **S** (public events of their own wedding only).
- Every `weddingId`/event id in a URL is attacker-controlled → resolve `weddingId` server-side and
  re-check membership on every action/loader; `getPublicTimeline` filters `visibility = 'public'`
  server-side, so a guest can never receive `planner_only` rows even via a forged request.
- Reorder ids are validated to be exactly this wedding's events (no cross-tenant id injection).
- No public mutation endpoint here → no new rate limit; CSRF on all actions (`07`).

## Accessibility
- Reorder has a **full keyboard path** (drag-drop is enhancement only, per `12`/CLAUDE.md): each row
  has "move up / move down" controls (and/or grab + arrow-key reordering); changes announced via
  `aria-live` ("Dinner moved to position 4 of 7"). Semantic ordered list; every control has a real
  `<label>`; visibility shown by text/icon, not color alone; focus stays on the moved item; dialogs
  trap+restore focus.

## Performance
- Small bounded dataset (one wedding's events) — single ordered query, no pagination, no N+1.
- Public timeline served from `cache:timeline` (near-static, mobile-fast for the guest site `18`).
- Reorder writes `sort_order` in one transaction; client reorder widget lazy-loaded (`next/dynamic`).

## Testing
- Unit: the anchor invariant (`startsAt` XOR `timeOfDay`) accepts/rejects correctly; `sort_order`
  assignment from `orderedIds`; venue-local time formatting.
- Integration: add → reorder → `getPublicTimeline` reflects new order and **excludes** `planner_only`;
  cache invalidated on each write; `wedding.created` leaves an empty timeline.
- Authorization: a guest cannot reach the builder or any `planner_only` event; a principal cannot
  reorder/edit a wedding they don't belong to (cross-tenant test).

## Implementation steps
1. Add the `timeline_visibility` enum to `00 §7`; implement `timeline_events` table + CHECK + indexes; migration.
2. Zod schemas (discriminated `timelineEventSchema`, `reorderTimelineSchema`) + `z.infer` types.
3. Queries (`listTimelineForPlanner`, cached `getPublicTimeline`) + mutations (CRUD + `reorderTimeline` txn).
4. Actions (authorize `timeline.manage`) + cache/tag invalidation on every write.
5. Planner builder UI: ordered list, add/edit dialog, keyboard + drag reorder with live announcements.
6. Expose `getPublicTimeline` for `18` to render the public section.
7. i18n catalogs (`timeline.*`, ro + en) + venue-local time formatting.
8. Tests (above).

## Definition of done
- Inherits `README.md §6`. Plus: CRUD + keyboard-and-drag reorder on `timeline_events`; the anchor
  invariant (absolute time XOR time-of-day) is enforced in DB + Zod + tested; the **public** view
  exposes only `visibility = 'public'` events and feeds `18` via `cache:timeline`, invalidated on
  every write; the **planner** view shows all events in venue-local time; cross-tenant and
  guest-cannot-see-`planner_only` isolation proven.

## Out of scope / future
- Per-event reminders/notifications to vendors or guests, multi-day itineraries, and assigning
  responsible vendors to events — `33-future-backlog.md`. AI-generated draft schedules belong to
  `30-ai-assistant.md`, not here.
