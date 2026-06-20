# 17 — Menu Planning  (project-features.md #7)

> Goal: define the wedding's menus, let guests pick one per person during RSVP, and produce a
> restaurant-ready meal-count summary.

## Status & dependencies
- Phase 2 (spine). Depends on: `15-guest-management.md` (`guests.menu_id`), `16-rsvp-management.md`
  (selection happens during RSVP; shared tally `01 §5`), `08`, `11`, `12`, `10` (export).
- Blocks: nothing hard; feeds `29-analytics` (menu breakdown) and the restaurant report.
- Decisions gating: none locked open.

## Golden rules in focus
- `weddingId`-scoped; `menu.manage` for the couple, `menu.chooseOwn` for guests.
- Meal counts come from the shared tally module (`01 §5`) — one definition, reused everywhere.

## User stories / acceptance scenarios
- As a couple/planner, I can create menus: e.g. **Menu A**, **Menu B**, **Vegetarian**, **Vegan**,
  **Child menu** (kind + name + description), reorder and activate/deactivate them.
- As a **guest**, I choose a menu **per attending person** while RSVPing (`16`).
- As a couple/planner, I see an automatic **summary**: counts per menu (e.g. chicken/fish/
  vegetarian/vegan/children) over **attending** guests, plus a list of dietary notes.
- I can export a **restaurant-ready report** (counts + dietary list, printable/Excel).

## Data model (Drizzle)
- Owns `menus` (`00` registry): `wedding_id`, `name`, `kind` (`standard`/`vegetarian`/`vegan`/
  `child`/`custom`), `description`, `is_active`, `sort_order`, timestamps. Index on `wedding_id`.
- Selection is `guests.menu_id` (owned by `15`/`01`); set during RSVP (`16`). `onDelete: set null`
  so deleting a menu doesn't orphan a guest — but guard deletion when guests reference it (warn/reassign).
- Meal counts = `mealCounts[menuId]` from the tally module (`01 §5`): attending guests grouped by
  `menu_id` (NULL = "unassigned").

## Validation (Zod)
- `menuSchema` (name, kind, description?, isActive, sortOrder). `chooseMenuSchema` is part of
  `submitRsvpSchema` (`16`) — not duplicated here.

## Server layer (`features/menu/server/`)
- `queries.ts`: `listMenus(weddingId)`, `getMenuSummary(weddingId)` (read-through `cache:menu-summary`,
  computed via tally), `listDietaryNotes(weddingId)` (attending guests with non-empty `dietary`).
- `mutations.ts`: `createMenu`, `updateMenu`, `reorderMenus`, `deactivateMenu`, `deleteMenu`
  (guarded when referenced).
- `actions.ts`: CRUD actions (authorize `menu.manage` → mutate → emit `menu.updated`? — note: there
  is no `menu.*` event in `00 §4`; menu changes invalidate `cache:menu-summary` directly and, if they
  affect counts, the RSVP/analytics caches. If a menu event is needed later, **add it to `00 §4`
  first**). `requestMenuReportAction({ weddingId, format })` → export job.

## Events
- Emit: none currently (see note above — add to `00 §4` if introduced).
- Consume: reacts to `rsvp.submitted`/`rsvp.updated` indirectly via the shared cache invalidation in
  `16` (menu summary is invalidated there). No separate handler needed unless decoupling is wanted.

## Background jobs
- **Restaurant report** export (`media` queue): render counts-per-menu + dietary list to Excel/PDF,
  store via `10`, mark ready. Localized headers.

## Caching
- `cache:menu-summary:<weddingId>` (TTL minutes); invalidated on `rsvp.*`, `guest.*`, and menu writes
  (`04` `invalidateRsvp` should also clear menu-summary — keep them together).

## Routes & UI
- `/(app)/weddings/[weddingId]/menu` — server component: menu list (create/edit/reorder/activate),
  the live summary (counts per menu + total attending + unassigned), dietary notes list, export button.
- The guest-facing menu picker is rendered inside the RSVP form (`16`), reading `listMenus` (active only).
- States: empty (no menus → CTA), summary updating (revalidates on RSVP changes), export-ready.

## i18n
- Namespace `menu.*`. Menu names are user content (not catalog strings) but kind labels and report
  headers are localized. Child/vegetarian/vegan conveyed with text (not color/icon alone).

## Security & authorization
- `menu.manage` for all mutations + summary/report; `menu.chooseOwn` for guests (enforced in `16`).
- Guests only ever see **active** menus for **their** wedding; a guest cannot read another wedding's menus.

## Accessibility
- Reorder has a keyboard path (not drag-only) and announces changes; the picker uses real radio/select
  with labels; summary is a semantic table.

## Performance
- Summary served from cache; the picker reads a small active-menus list. No N+1 (group-by in one query).

## Testing
- Unit: `mealCounts` grouping (incl. unassigned bucket, child menu, deactivated menus excluded from
  the picker but still counted if already chosen) — via the tally module tests (`01 §5`).
- Integration: create menus → guests choose during RSVP → summary + report reflect attending only;
  deleting a referenced menu is guarded; cross-tenant isolation.

## Implementation steps
1. Implement `menus` table + migration.
2. `menuSchema` + CRUD mutations (guard delete when referenced; reorder).
3. Queries: `listMenus`, cached `getMenuSummary` (via tally), `listDietaryNotes`.
4. CRUD actions + cache invalidation (wire menu-summary into `04` `invalidateRsvp`).
5. Restaurant-report export job (Excel/PDF via `10`).
6. UI: menu manager + live summary + dietary list + export; active-menus picker consumed by `16`.
7. Tests (above).

## Definition of done
- Inherits `README.md §6`. Plus: menus CRUD with kinds + activation + reorder (keyboard-accessible);
  per-person selection during RSVP; live counts per menu over **attending** guests via the shared
  tally; dietary list; restaurant-ready Excel/PDF export; menu-summary cache invalidates on RSVP/guest/
  menu changes.

## Out of scope / future
- Per-course menus, drink packages, allergen taxonomy, cost-per-plate (could feed `24-budget`). AI
  menu suggestions (`30`).
