# 32 — Wedding Planner CRM (Professional Tier)  (project-features.md #20)

> Goal: an **agency** layer for professional planners — an `organizations` tenant over many weddings
> with client management, tasks, internal notes, a team, a cross-wedding calendar, a reusable vendor
> database, and revenue tracking.

## Status & dependencies
- Phase 6. Depends on: `00` (CRM table names, `crm.*`, routes `/crm/*`), `01 §6` (money), `07`
  (`authorize`), `08` (`wedding_members`, `withWeddingAccess`), `14` (planner dashboard/upcoming — the
  calendar extends it), `21-vendor-management.md` (`org_vendor_directory` **copyable into** a wedding's
  `vendors`), `06`, `11`, `12`, `13`. Blocks: nothing — top of the stack.
- Decisions gating: **billing/subscription is out of scope** (see below). The tier **gate** (is this user
  a pro/org member) exists here; what they pay is deferred.

## Golden rules in focus
- **Authorize on the server, every time.** `crm.*` is **planner-only** (`00 §2`); guests/newlyweds are
  denied the whole `/crm` surface.
- **Everything is scoped** — CRM data to an `organizationId`, wedding data to a `weddingId`.
- **Money is integer minor units + a `currency`** (`01 §6`); revenue arithmetic never floats.
- Heavy/cross-wedding aggregation (revenue rollups) runs in an **idempotent job**, not inline.

## The org ↔ wedding authorization composition (the crux)
Two scopes, two checks; wedding access **composes** org membership with per-wedding membership:

```ts
// lib/auth/rbac.ts — NEW org-level chokepoint, parallel to authorize() (07).
// Grants iff principal is a `user` with an organization_members row in organizationId; capability ∈ crm.*
export const authorizeOrg = async ({ principal, organizationId, capability }: AuthorizeOrgInput) =>
  /* typed { ok } | { ok:false; error:'unauthorized' } */
```

The rule, stated once:
1. **CRM/org data** (`crm_clients`, `crm_tasks`, `crm_notes`, `org_vendor_directory`, team) is gated
   **only** by `authorizeOrg` on the org resolved from the principal's membership. No wedding involved.
2. A wedding belongs to an org via a nullable **`weddings.organization_id`** (a new column on the
   **shared** `weddings` table → added in `01` with a migration note, not here).
3. **Acting on a wedding** is gated by the existing wedding-level `authorize` (`07`), now extended to
   grant when **EITHER** a direct `wedding_members` row exists **OR** the principal is an
   `organization_members` of that wedding's `organization_id`. So any org member manages every wedding
   linked to their org — but a wedding **not** linked, or one in another org, fails both clauses and is
   denied. Linking is just `linkWeddingToOrganization` setting `organization_id`; **no row fan-out**, so
   revoking org membership instantly revokes wedding access. A forged id fails both clauses.

## User stories / acceptance scenarios
- As an **org owner**, I create an **agency** and **invite team members** (owner/member).
- As an **org member**, I manage **multiple weddings** (every wedding linked to the org) from one place.
- I manage **clients** (with an optional linked wedding), keep **internal notes**, and run **tasks**
  (assign, reschedule, complete).
- I see a **planner calendar**: upcoming events across all my org's weddings + task due dates (extends `14`).
- I keep a **reusable vendor database** and **copy** an entry into a wedding's `vendors` (`21`) in one click.
- I track **revenue** per wedding and across the agency (contracted vs collected vs outstanding).

## Data model (Drizzle)
Owns the six CRM tables from `00 §3` (defines their columns here). All carry `created_at`/`updated_at`.

- **`weddings.organization_id`** — nullable FK `→ organizations.id (onDelete: set null)` on the shared
  `weddings` table; **added in `01`** per `01 §8`. CRM references it; it does not redefine `weddings`.
All FKs to `organizations` are `onDelete: cascade`; `wedding_id`/user FKs are `set null` unless noted.
- `organizations`: `name`, `owner_user_id` (→ `users`). Index `owner_user_id`.
- `organization_members`: `organization_id`, `user_id` (cascade), `org_role` (enum `org_role`:
  `owner`/`member`), `invited_by`?. **Unique (organization_id, user_id)**; index each FK.
- `crm_clients`: `organization_id`, `display_name`, `contact_name`?/`contact_phone`?/`contact_email`?,
  `wedding_id`?, `status` (enum `crm_client_status`: `lead`/`active`/`closed`), `contract_value_minor`
  (bigint, 0), `collected_minor` (bigint, 0), `currency` (`RON`), `notes`?. Indexes `organization_id`,
  `wedding_id`.
- `crm_tasks`: `organization_id`, `wedding_id`?, `client_id`? (→ `crm_clients`), `title`, `description`?,
  `due_date` (timestamptz), `status` (enum `crm_task_status`: `todo`/`in_progress`/`done`),
  `assignee_user_id`?. Indexes `(organization_id, status)`, `(organization_id, due_date)`, `assignee_user_id`.
- `crm_notes`: `organization_id`, `client_id`? (cascade), `wedding_id`?, `body`, `author_user_id`. Indexes
  `organization_id`, `client_id`, `wedding_id`. **Internal only** — never shown to a guest or couple view.
- `org_vendor_directory`: `organization_id`, `category` (`vendor_category`, `00 §7`), `name`,
  `contact_person`?/`phone`?/`email`?/`website`?, `default_contract_value_minor`? (bigint), `currency`
  (`RON`), `notes`?. Index `organization_id`. A reusable template **copied** into a wedding's `vendors`
  (`21`) — never read by wedding-scoped code.
- **Revenue grain:** money lives on `crm_clients` — **a client is the org's record of one wedding**
  (`wedding_id`). Per-wedding revenue = the linked client's figures; agency revenue = sum over org clients
  (single-currency, `01 §6`). No ledger table in MVP (invoicing deferred).
- New enums (add to `00 §7`): `org_role`, `crm_client_status`, `crm_task_status`.
- Migration: add `weddings.organization_id` (in `01`'s set) + the three enums + the six tables; existing
  weddings get `organization_id = NULL`.

## Validation (Zod)
- One schema per boundary: `createOrganizationSchema`, `inviteOrgMemberSchema` (email, orgRole),
  `crmClientSchema` (displayName, contact*, weddingId?, status, contractValueMinor, currency),
  `crmTaskSchema` (title, description?, dueDate, status, weddingId?, clientId?, assigneeUserId?),
  `crmNoteSchema`, `orgVendorSchema`, `copyVendorToWeddingSchema` (orgVendorId, weddingId),
  `recordCollectedSchema` (clientId, amountMinor). `moneyMinorSchema = z.number().int().nonnegative()`,
  `currencySchema = z.string().length(3)`. Types via `z.infer`. Cross-field: any `weddingId`/`clientId`
  referenced must belong to the **same org** (re-checked server-side — ids are attacker-controlled).

## Server layer (`features/crm/server/`)
- `queries.ts` (each takes `organizationId`; org-scoped, typed DTOs): `listClients`/`getClient`,
  `listTasks` (filter status/assignee/wedding/due), `listNotes`, `listOrgVendors`, `listTeam` — keyset-
  paginated. `getPlannerCalendar` merges org weddings (by `event_date`, reusing the `14` query) with task
  `due_date`s. `getRevenueOverview` — read-through cache; per-client + agency totals via the **pure**
  `domain/revenue-math.ts`; one query, no N+1.
- `mutations.ts` (pure ops; same-org FK checks; single-currency guard `01 §6`): org CRUD
  (`createOrganization`, `addOrgMember`/`removeOrgMember`/`changeOrgRole`); client/task/note CRUD
  (incl. `completeTask`); org-vendor CRUD; `recordCollected` (revenue);
  `linkWeddingToOrganization({ organizationId, weddingId })` — sets `weddings.organization_id` (no row
  fan-out; access composes via `authorize`); `copyOrgVendorToWedding({ organizationId, orgVendorId,
  weddingId })` — inserts a `vendors` row (`21`) in that wedding, template intact.
- `actions.ts` (pipeline `00 §1.1`): validate → **`authorizeOrg`** (org resolved from the principal's
  membership, never from the URL) → mutate → emit `crm.*` → revalidate. The wedding-touching actions
  (`linkWeddingToOrganizationAction`, `copyOrgVendorToWeddingAction`) **also** `authorize` the target
  `weddingId` (`vendor.manage`, via `withWeddingAccess`).

## Events (`features/crm/events/`)
- Emit (add all to `00 §4`; payloads carry `organizationId`, the bridge events also `weddingId`):
  `org.created`; `org.member_invited` → team-invite email (`09`); `crm.client_created`/`_updated`,
  `crm.task_created`/`_updated`, `crm.note_added`; `crm.revenue_recorded` → invalidate revenue cache;
  `crm.wedding_linked` (+`weddingId`) → bump calendar cache; `crm.vendor_copied` (+`weddingId`,
  +`vendorId`) → audit.
- Consume: `wedding.published`/`rsvp.submitted` (`16`/`18`) → invalidate the **calendar** cache for the
  wedding's org so the cross-wedding view stays fresh. Idempotent.

## Background jobs
- **Revenue rollup** (`analytics` queue, job `crm-revenue-rollup`, payload `{ organizationId }` Zod-
  validated): recompute agency totals from org clients in minor units (single currency). **Idempotent**
  (recompute-from-source, not increment); key = `organizationId`; BullMQ retry/backoff. Fired by the
  `crm.revenue_recorded` handler for large orgs; small orgs read live. No new queue (`00 §5`).

## Caching
- `cache:crm-revenue:<organizationId>` (TTL minutes) — agency totals; invalidated on every revenue write
  and the rollup. `cache:crm-calendar:<organizationId>` (TTL minutes) — merged events/tasks; invalidated on
  task writes, `crm.wedding_linked`, and the consumed `wedding.published`/`rsvp.submitted`.
- *(Both are new Redis namespaces + `cacheTag` → add to `00 §5`.)* Every key has a TTL; a cold cache
  recomputes identically. Client/task/note lists are authority data — read live (paginated), uncached.

## Routes & UI
- All under `/(app)/crm/*` (`00 §6`), **server components** by default (`'use client'` only for dialogs/
  inline edits): `/crm` overview · `clients` · `tasks` · `calendar` · `team` · `vendors` · `revenue`.
- A **tier gate** wraps the `/crm` segment: a non-org user (no `organization_members` row) is redirected to
  an "upgrade / create agency" CTA. The gate is the membership check, **not** a payment check (billing
  deferred). `/crm/team` mutations are **owner-only**.
- States: empty (CTA), loading (Suspense skeletons), error (typed), success.

## i18n
- Namespace `crm.*`. Statuses, roles, calendar labels, revenue phrasing localized; **money + dates
  formatted at render** (`11`); layout survives longer translations. No hard-coded strings.

## Security & authorization
- **Every** `crm.*` capability is **planner-only** (`00 §2`); newlyweds and guests are denied `/crm`
  entirely. `crm.team` (invite/role/remove) and revenue **writes** are **org-owner-only**; members read.
- Authorization follows the composition rule (crux): org data via `authorizeOrg`, wedding-touching actions
  via that **plus** the wedding-level `authorize`. The org is re-resolved from the principal's membership;
  every linked id is re-checked to belong to that org.
- Rate-limit team-invite issuance (`04`); revenue figures only to authorized org members.

## Accessibility
- Task board and client/team tables are semantic (header `scope`); filters and money/date inputs have real
  `<label>`s; status changes and totals announced (`aria-live`); the calendar is keyboard-navigable with a
  non-visual list alternative; status uses text+icon (not color alone); AA contrast; focus managed in
  dialogs; `prefers-reduced-motion` honored.

## Performance
- Keyset pagination on lists; indexed by `organization_id` (+ status/assignee/due/wedding). Calendar and
  revenue read cached aggregates; revenue math is one join + pure rollup (no N+1). Lazy-load dialog bundles
  (`next/dynamic`).

## Testing
- **Unit (highest priority — money math):** `domain/revenue-math.ts` — `outstanding = contracted −
  collected`; per-client and agency rollups; **minor units only** (1500.00 RON = `150000`); sum only
  matching currencies; empty org = 0.
- **Authorization (critical):** newlyweds/guests cannot reach `/crm`; org A's member cannot touch org B's
  data; an org member **can** manage a wedding **linked** to their org without a direct `wedding_members`
  row but **cannot** reach an **unlinked** wedding or one in another org (both composition branches);
  `crm.team`/revenue writes are owner-only.
- **Idempotency:** replaying `crm.revenue_recorded` / the rollup yields the same agency total;
  `copyOrgVendorToWedding` run twice is deterministic.
- **Integration:** create org → invite member → add client linked to a wedding → add tasks/notes → copy a
  directory vendor into the wedding's `vendors` (`21`) → record collected → revenue + calendar caches
  invalidate; the calendar merges org weddings + task due dates.

## Implementation steps
1. Registry: add `weddings.organization_id` **in `01`** (+ migration note); enums `org_role`,
   `crm_client_status`, `crm_task_status` to `00 §7`; the `crm.*` events to `00 §4`; the `crm-revenue`/
   `crm-calendar` namespaces to `00 §5`.
2. Implement the six CRM tables (incl. `crm_clients` revenue columns) + migration.
3. Extend wedding-level `authorize` to also grant on org membership of the wedding's `organization_id`;
   add `authorizeOrg`; tests for both branches.
4. Build + unit-test `domain/revenue-math.ts` (rollups, outstanding, currency guard) FIRST.
5. Zod schemas + same-org cross-field checks.
6. Queries (org-scoped keyset lists; calendar reusing `14`; cached revenue) + mutations (CRUD,
   `linkWeddingToOrganization`, `copyOrgVendorToWedding`, `recordCollected`).
7. Actions (`authorizeOrg`; wedding-touching actions also `authorize` the wedding) + `crm.*` events +
   consumed `wedding.published`/`rsvp.submitted` calendar invalidation.
8. Revenue rollup job (`analytics`, idempotent) + cache invalidation; then the `/crm/*` UI behind the
   tier gate; then tests (above).

## Definition of done
- Inherits `README.md §6`. Plus: an agency with team members (owner/member); org-scoped clients, tasks,
  notes, and reusable vendor directory; a directory vendor copyable into a wedding's `vendors` (`21`); the
  planner calendar merges org weddings + task due dates; revenue (contracted/collected/outstanding) tracked
  per-client and agency-wide in **minor units + currency**, math unit-tested; **`crm.*` is planner-only and
  wedding access composes org membership with per-wedding membership** — an org member reaches linked
  weddings, never unlinked ones (proven by test); cross-org isolation proven.

## Out of scope / future
- **Billing/subscription** (what makes a user "pro"): the tier **gate** exists; the **payment rail, plans,
  and metering are deferred** (ties to the registry payment rail D8) — see `33-future-backlog.md`.
- Invoicing/payment scheduling and a full revenue **ledger** (MVP derives totals from `crm_clients`);
  client portal; vendor **marketplace** (`33`); CRM reporting/exports; per-org custom roles beyond
  owner/member; multi-currency agency totals (FX).
