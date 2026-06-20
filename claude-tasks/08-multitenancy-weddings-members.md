# 08 — Multi-tenancy: Weddings & Members

> Goal: the tenant root (`weddings`) and the membership join (`wedding_members`) that grants access,
> plus the slug system and the scoping helpers every feature uses to resolve "which wedding, and may
> this principal touch it."

## Status & dependencies
- Phase 1 (foundation). Depends on: `01-data-model.md` (these tables are defined there), `03` (db),
  `07` (authorize). Blocks: `14-accounts` and every wedding-scoped feature.

## Golden rules in focus
- A wedding is the tenant boundary; **everything is scoped to `weddingId`** and gated by membership/role.
- Access is granted through **membership**, never inferred from the URL slug.
- A planner accesses many weddings; a newlywed usually one.

## What to build

### 1. Tables
- `weddings` and `wedding_members` as frozen in `01 §2`. (Defined there; this file owns their
  mutations/queries.)

### 2. Slugs (`features/weddings/domain/slug.ts`)
- Generate a URL-safe slug from couple names (`"Mihai & Andreea" → "mihai-si-andreea"`); diacritics
  folded (ro-aware), collisions resolved with a suffix. Uniqueness enforced by the DB unique index.
- Slug is **display routing only** (`01 §2`); never an access grant. Support both `app.ro/<slug>`
  and `<slug>.app.ro` (host-based) resolution → same wedding.

### 3. Membership & scoping (`features/weddings/server/`)
- `queries.ts`:
  - `getWeddingForPrincipal({ principal, weddingId })` — returns the wedding **only if** the principal
    is authorized (calls `authorize`); the canonical loader feature pages use.
  - `listWeddingsForUser(userId)` — the planner/newlywed dashboard list (joined via `wedding_members`).
  - `resolveWeddingBySlug(slug)` — public resolution for the guest site (returns published wedding
    or 404; does **not** grant management access).
- `mutations.ts`:
  - `createWedding({ createdBy, coupleNames, eventDate, defaultLocale })` — creates the wedding **and**
    the creator's `wedding_members` row (role `newlywed` or `planner`) in one transaction.
  - `addMember({ weddingId, userId, role, invitedBy })`, `removeMember`, `changeMemberRole`.
- `actions.ts`: `createWeddingAction`, `inviteMemberAction`, etc. — full pipeline; emit
  `wedding.created`, `member.invited`.

### 4. The scoping contract for every other feature
- Feature loaders/actions resolve `weddingId` server-side, then call `authorize` (`07`). They never
  read `params.weddingSlug`/`params.weddingId` as trust. A helper
  `withWeddingAccess({ request, weddingId, capability }, fn)` wraps "resolve principal → authorize →
  run" so feature code can't forget the check.

## Events
- Emit: `wedding.created` (seed defaults: default message templates, an empty timeline, analytics
  baseline — via handlers), `wedding.published` (`18`), `member.invited`.
- Consume: `member.invited` → send the member-invite email (`09`).

## Caching
- `cacheKey.weddingSite(slug)` is owned by the public site (`18`); creating/publishing/editing a
  wedding invalidates it. Membership changes are not cached (authority data).

## Testing
- A user with no membership cannot load or mutate a wedding (forged id/slug).
- `createWedding` atomically creates the membership; a planner can hold many weddings; role changes
  respect the matrix.
- Slug generation: diacritics, collisions, host-based vs path-based resolution map to the same wedding.

## Implementation steps
1. Implement `weddings` + `wedding_members` migrations (with `01`).
2. Slug domain module (+ unit tests for ro diacritics/collisions).
3. Queries (`getWeddingForPrincipal`, `listWeddingsForUser`, `resolveWeddingBySlug`).
4. Mutations (`createWedding` transactional, member management).
5. Actions + events (`wedding.created`, `member.invited`).
6. `withWeddingAccess` scoping wrapper.
7. Tests: tenant isolation, membership grant, slug behavior.

## Definition of done
- Inherits `README.md §6`. Plus: access is membership-derived (never slug-derived); `createWedding`
  is atomic; `withWeddingAccess` is available for all features; tenant-isolation tests pass.
