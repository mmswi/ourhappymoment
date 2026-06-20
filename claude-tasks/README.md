# ourhappymoment — Implementation Task Plan

This directory is the **build plan** for the project. It turns `project-features.md` (the
*what*) into ordered, detailed, Claude-executable task files (the *how*), all obeying the
contract in `/CLAUDE.md` (the *rules*).

> **Read order for any work session:**
> 1. `/CLAUDE.md` — the non-negotiable rules. They override everything.
> 2. This `README.md` — where the task fits, what it depends on, the global conventions.
> 3. `00-conventions-and-registry.md` — canonical names (tables, events, queues, routes, Redis keys, RBAC). **Never invent a name that already lives here.**
> 4. `01-data-model.md` — the frozen shared schema (identity, weddings, guests, RSVP grain). **Feature files reference it; they never re-derive it.**
> 5. The specific numbered task file you are implementing.

If anything in a task file appears to contradict `/CLAUDE.md`, **stop and flag it** —
the golden rules win.

---

## 1. What we are building

A multi-tenant SaaS — a "Wedding Operating System" — for planning Romanian weddings end to
end. Three principals:

- **newlywed** — owns (usually) one wedding; full management of it.
- **planner** — a professional managing many weddings (and, in the pro tier, an agency/team).
- **guest** — no account; enters via a signed **magic link**; scoped to exactly one wedding.

Everything is scoped to a `weddingId` (the tenant boundary) and gated by membership/role.
The product is bilingual now (Romanian + English) and structured for more languages later.

## 2. Runtime shape (recap of `/CLAUDE.md`)

Two processes, one codebase:

- **`web`** — Next.js App Router. Handles requests, reads/writes Postgres, reads/writes the
  Redis cache, and **emits events / enqueues jobs**. Returns fast; never does slow work inline.
- **`worker`** — Node process consuming BullMQ queues: messaging, media processing/moderation,
  analytics rollups, AI generation, exports. Scales independently.

The mantra for every feature: **validate (Zod) → authorize (RBAC) → mutate (Drizzle) → emit
event → revalidate cache/UI.** Anything external, heavy, or fan-out is a **job**, not a request.

## 3. Locked decisions (were "Decisions to confirm")

These were open in `/CLAUDE.md`; they are now decided for the purposes of these task files.
Each affected file repeats the relevant one in its header.

| Decision | Choice | Notes |
|---|---|---|
| **Styling** | **Tailwind CSS** | Design tokens in `tailwind.config`; no magic numbers; tokens map to the design system in `12-design-system-and-a11y.md`. |
| **Email provider** | **Resend** (behind `EmailProvider` interface) | Swappable adapter. Worker-only. |
| **WhatsApp provider** | **Meta WhatsApp Cloud API** (behind `WhatsAppProvider` interface) | Swappable adapter. Worker-only. Template-message approval is an external dependency — track it. |
| **Object storage** | **Cloudflare R2** (S3-compatible, behind `StorageProvider` interface) | Media, documents, ZIP exports. Swappable. |
| **AI provider** | **Anthropic Claude** (latest models; behind `AiProvider` interface) | Worker-only. See `30-ai-assistant.md`. |
| **Client data layer** | **Server data + Server Actions**; local component state only where genuinely interactive (seating planner, website editor) | No app-wide client store for server data. The seating planner may use a small feature-scoped reducer/store — never global. |
| **Payments (registry/honeymoon fund)** | **Deferred** — interface now, vendor later | See `27-wedding-registry.md`; real money movement is out of MVP scope. |

> **Provider rule:** all four external vendors sit behind a typed interface in their foundation
> file. Feature code depends on the **interface**, never the SDK. Swapping a vendor = writing one
> new adapter. Adapters live and run **only in the worker**.

---

## 4. Build phases & dependency graph

Files are numbered in **build order**. A later number may depend on any earlier one; a file
never depends on a higher-numbered file. Each file's header lists its exact dependencies.

### Phase 0 — Reference (read first, written once, rarely changes)
```
00-conventions-and-registry.md   Canonical names + the action/query patterns every file follows
01-data-model.md                 Frozen shared schema: identity, tenancy, guests, RSVP grain
```

### Phase 1 — Foundation / platform plumbing (no domain features yet)
```
02-scaffolding-and-tooling.md    Next.js + TS strict, Bun, Biome, env (Zod), two-process setup
03-database-drizzle.md           Drizzle client, migrations, schema composition, conventions
04-redis-cache-and-ratelimit.md  ioredis client, cache helpers, rate limiter, key namespaces
05-queue-and-worker.md           BullMQ queues, worker bootstrap, job conventions, idempotency
06-event-bus-and-registry.md     Typed event bus over BullMQ; name→payload registry
07-auth-sessions-and-rbac.md     Argon2id, Redis sessions, CSRF, magic links, RBAC core
08-multitenancy-weddings-members Weddings (tenant root), wedding_members, slugs, scoping helpers
09-messaging-and-notifications.md Email + WhatsApp + delivery tracking + templating (shared infra)
10-media-and-storage.md          Uploads, safe keys, worker processing/moderation, ZIP export
11-i18n.md                       Message catalogs (ro/en), locale routing, formatting (feature #13)
12-design-system-and-a11y.md     Tailwind tokens, shared primitives, the a11y baseline
13-observability-and-errors.md   Logging, error taxonomy (expected vs unexpected), result types
```
> **Dependency note:** 07 (auth) and 08 (multitenancy) co-depend with `01-data-model.md`; build
> them together. 09 and 10 are shared infra the advisor flagged — invitations, reminders, and
> save-the-date all sit on 09; photo-feed, vendor documents, and gallery export all sit on 10.

### Phase 2 — Core domain spine (co-defines the data model; build before anything reads guests)
```
14-accounts-and-roles.md         Feature #1: register/login, the dashboards' shell, role routing
15-guest-management.md           Feature #4: guest_groups + guests, import/export (the central entity)
16-rsvp-management.md            Feature #3: the household→per-person RSVP flow + dashboard
17-menu-planning.md              Feature #7: menus + per-guest selection + meal summary report
```

### Phase 3 — Guest-facing experience
```
18-wedding-website.md            Feature #2: public site / digital invitation (cacheable, near-static)
19-invitations-and-reminders.md  Feature #5: magic-link delivery via WhatsApp/email + reminder campaigns
```

### Phase 4 — Planning tools (depend on guests; mostly independent of each other)
```
20-table-planner.md              Feature #8: visual + keyboard seating, capacity validation, reports
21-vendor-management.md          Feature #9: vendors, financial tracking, document uploads
22-accommodation-management.md   Feature #10: places, rooms, guest assignment, occupancy reports
23-timeline-schedule.md          Feature #12: schedule builder (guest view + planner ops view)
24-budget-planner.md             Feature #18: categories/items, planned vs actual (links to vendors)
```

### Phase 5 — Media, engagement, growth
```
25-wedding-feed-photos.md        Feature #11: guest photo/video upload, moderation, feed, ZIP export
26-save-the-date.md              Feature #16: pre-invitation WhatsApp/email campaign + landing page
27-wedding-registry.md           Feature #17: cash gifts / gift list / honeymoon fund
```

### Phase 6 — Discovery, intelligence, professional tier
```
28-venue-discovery.md            Feature #6: cross-tenant venue directory + Maps + saved venues
29-analytics-dashboard.md        Feature #19: KPI dashboard (reads many features; rollups via worker)
30-ai-assistant.md               Feature #14: generate invitation/story/copy/FAQ/reminder text
31-ai-attendance-prediction.md   Feature #15: expected attendance, no-show, meal & accommodation estimates
32-planner-crm.md                Feature #20: agencies — clients, tasks, team, calendar, vendor DB, revenue
```

### Phase 7 — Backlog
```
33-future-backlog.md             The "Future Features" list, captured at lighter detail with hooks
```

> **Feature #13 (Multilingual Support)** is not a standalone file — it is the i18n foundation
> (`11-i18n.md`) plus the "i18n" section every feature file carries. Translatability is a
> cross-cutting requirement, not a phase.

### Critical-path summary
```
02 scaffolding
   └─ 03 db ─ 04 redis ─ 05 queue ─ 06 events
                                       └─ 07 auth ─ 08 tenancy ─ 14 accounts
                                                                   └─ 15 guests ─┬─ 16 rsvp ─ 17 menu
                                                                                 ├─ 20 tables
                                                                                 ├─ 22 accommodation
                                                                                 └─ (most planning tools)
   09 messaging ─ 19 invitations ─ 26 save-the-date
   10 media ─ 25 photo-feed / 21 vendor-docs / 25 zip-export
   16 rsvp ─ 29 analytics / 31 ai-prediction
```
Build left to right. **15-guest-management is the keystone** — RSVP, menu, tables, accommodation,
analytics, and predictions all read guests.

---

## 5. The task-file template

Every **feature** file (14–33) follows this exact section order. Foundation files (02–13) use
the same spirit but may drop sections that don't apply (e.g. a pure-infra file has no "i18n").
Keep headings identical so files are skimmable and diffable.

```md
# NN — <Feature name>  (project-features.md #<n>)

> One-sentence goal.

## Status & dependencies
- Phase, depends on (links to other task files), blocks.
- Decisions-to-confirm that still gate this file (or "none — all locked").

## Golden rules in focus
- The 2–4 rules from /CLAUDE.md that bite hardest here, named explicitly.

## User stories / acceptance scenarios
- As a <role>, I can <do X> so that <Y>. Group by role. These become the DoD.

## Data model (Drizzle)
- Tables owned by THIS feature: columns (name, type, null?, default), FKs, indexes, constraints.
- Reference shared tables from 01-data-model.md by name; do not redefine them.
- Money = integer minor units + currency. Timestamps = timestamptz (UTC). Enums named.
- Migration notes.

## Validation (Zod)
- Input/output schemas at every boundary; `z.infer` the TS types from them.

## Server layer  (features/<x>/server/)
- queries.ts  — read fns, each filters by weddingId, returns typed rows/DTOs.
- mutations.ts — write fns: the pure data ops.
- actions.ts  — Server Actions: validate → authorize → mutate → emit event → revalidate.
- Signatures + the authorization check each one makes (which RBAC capability).

## Events  (features/<x>/events/)
- Emitted: <name> → payload (must exist in the registry).
- Consumed: which events this feature handles, and the idempotent side effect.

## Background jobs
- Queue, job name, payload (Zod), idempotency key, retry/backoff, scheduling (delayed/repeatable).

## Caching
- Keys (from the registry namespace), TTLs, and the exact write paths that invalidate them.

## Routes & UI
- Route paths (public / app / api). Server vs client component split (push 'use client' leafward).
- States: loading (Suspense), empty, error, success. Key interactions.

## i18n
- Message namespace/keys added. No hard-coded user-facing strings.

## Security & authorization
- The authorization matrix for this feature (capability × role). Rate limits. Input/file handling.
- "Assume every id in the URL is attacker-controlled" — the re-check this feature makes.

## Accessibility
- The concrete WCAG-AA obligations for THIS UI (keyboard path, labels, announcements, contrast).

## Performance
- Pagination, indexes used, caching, bundle/lazy-load notes.

## Testing
- Unit (pure domain logic — the money/attendance/capacity math).
- Integration (the critical server flow, with queue mocked/in-process).
- Authorization + idempotency tests.

## Implementation steps
- The ordered TODO checklist. This is what Claude executes, top to bottom.

## Definition of done
- Checkboxes that must all be true. Includes the cross-cutting DoD (§6) by reference.

## Out of scope / future
- Explicitly deferred; link to 33-future-backlog.md where relevant.
```

---

## 6. Cross-cutting Definition of Done (every feature inherits this)

A feature is **not done** until all of these hold. Feature files reference this list rather than
repeating it; they only add feature-specific items.

- [ ] **Authz:** every mutation and protected loader calls the central RBAC check with a real
      `weddingId` resolved server-side. A principal cannot touch a wedding they don't belong to
      (there is a test proving it).
- [ ] **Validation:** every boundary (action input, route body/params, job payload) parses with
      Zod; types are `z.infer`-derived. No `any`, no non-null `!`.
- [ ] **Tenancy:** every query filters by `weddingId`. No cross-tenant read is possible via a
      forged id/slug.
- [ ] **Events/jobs:** slow/external/fan-out work is enqueued, not inline. Handlers are
      idempotent and isolated; they never throw back to the request.
- [ ] **Cache:** every cache key has a TTL and is invalidated on the write paths that affect it.
- [ ] **i18n:** zero hard-coded user-facing strings; ro + en catalogs updated; dates/numbers/money
      localized at render; layout survives longer translations.
- [ ] **a11y:** keyboard-operable; real `<label>`s; errors announced (`aria-live`), not color-only;
      AA contrast; focus managed; `prefers-reduced-motion` honored. Tested keyboard-only + SR.
- [ ] **Security:** public endpoints rate-limited (Redis); uploads validated server-side; no secret
      or internal detail (stack/SQL/3rd-party error) leaks to client or guest; CSRF on mutations.
- [ ] **Perf:** no N+1; lists paginated; `next/image` for media; client bundle watched; no fetch
      waterfalls (parallelize + Suspense).
- [ ] **Money/time:** money is integer minor units + currency; timestamps timestamptz UTC; both
      localized only at render.
- [ ] **Tests:** money/attendance/access-control paths covered; type-check + Biome lint + tests pass.
- [ ] **Code style:** ESM named-arrow exports only; no default exports; no barrels; destructure 3+
      args; positive booleans; named conditions; readable by a junior dev.

---

## 7. Decisions-to-confirm tracker

| # | Decision | Status | Owner | Blocks |
|---|---|---|---|---|
| D1 | Styling = Tailwind | ✅ locked | — | 12 + all UI |
| D2 | Email = Resend (interface) | ✅ locked | — | 09, 19, 26 |
| D3 | WhatsApp = Meta Cloud API (interface) | ✅ locked | — | 09, 19, 26 |
| D4 | Storage = Cloudflare R2 (interface) | ✅ locked | — | 10, 21, 25 |
| D5 | AI = Anthropic Claude (interface) | ✅ locked | — | 30, 31 |
| D6 | Client data layer = server + actions | ✅ locked | — | 20, 18 |
| D7 | **Hosting/deploy** (web + worker + PG + Redis location) | ⛔ open | user | 02 (infra), launch |
| D8 | **Payments rail** for registry/honeymoon fund | ⛔ deferred | user | 27 (real money) |
| D9 | **Maps/Places provider** (Google vs alt) + API budget | ⛔ open | user | 28 (venue discovery) |
| D10 | **WhatsApp template approval** (Meta business verification) | ⛔ external | user | 19, 26 go-live |
| D11 | **Antivirus/scan** for uploads (ClamAV vs hosted) | ⛔ open | user | 10, 25 hardening |
| D12 | **Error-tracking / metrics vendor** (Sentry vs alt) | ⛔ open | user | 13 (behind interface) |

> A file blocked on an open decision states it in its header and builds against an interface +
> documented placeholder. It does **not** silently pick a vendor.

---

## 8. Suggested milestones (PR-sized slices)

1. **M0 — Walking skeleton:** 02–06 (scaffolding, db, redis, queue, events). App boots; worker
   boots; one trivial event round-trips; env validated; CI runs type-check + Biome + tests.
2. **M1 — Identity & a tenant:** 07, 08, 14. Register/login, create a wedding, role-routed
   dashboards, membership-gated access.
3. **M2 — Guests & RSVP loop:** 15, 16, 11, 07-magic-links, 18 (minimal site). A guest opens a
   magic link, sees the site, and RSVPs; the couple sees counts. **This is the product's heart.**
4. **M3 — Outbound:** 09, 19. Send invitations + automated reminders via WhatsApp/email.
5. **M4 — Planning tools:** 17, 20, 21, 22, 23, 24. Menu, seating, vendors, accommodation,
   timeline, budget.
6. **M5 — Media & growth:** 10, 25, 26, 27. Photo feed + exports, save-the-date, registry.
7. **M6 — Intelligence & pro:** 28, 29, 30, 31, 32. Discovery, analytics, AI, planner CRM.

Each milestone should ship behind the same quality bar (§6). Don't start M(n+1) features that
read data M(n) hasn't created yet.

---

## 9. Conventions for these task files themselves

- Numbered prefixes encode build order; keep them stable once referenced.
- When a file needs a name (table, event, route, key), it **must** come from
  `00-conventions-and-registry.md`. If a needed name is missing there, add it there first, then use it.
- Keep code blocks illustrative (shape, signatures, key columns) — they show intent, not the final
  implementation. The implementing engineer/agent writes real code against `/CLAUDE.md`.
- Cross-link with relative paths (e.g. `see 15-guest-management.md`).
- Each file ends with a Definition of Done that inherits §6 and adds its specifics.
