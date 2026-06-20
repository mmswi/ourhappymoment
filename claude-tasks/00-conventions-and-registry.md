# 00 — Conventions & Canonical Registry

The single source of truth for **names** and **shared code patterns**. Every other task file
draws table names, event names, queue names, route paths, Redis keys, and RBAC capabilities from
here. **If a name you need is missing, add it here first, then use it** — never coin a parallel name.

---

## 1. Code patterns every file follows

### 1.1 The Server Action pipeline
Every mutation entry point (Server Action or non-GET route handler) runs the same five steps,
in order, and short-circuits on the first failure:

```ts
// features/<x>/server/actions.ts
export const submitRsvp = async (raw: unknown): Promise<ActionResult<RsvpView>> => {
  const parsed = submitRsvpSchema.safeParse(raw)          // 1. VALIDATE (Zod)
  if (!parsed.success) return invalid(parsed.error)

  const access = await authorizeGuest(parsed.data.token)   // 2. AUTHORIZE (server-side, RBAC)
  if (!access.ok) return access.error                      //    resolves a real weddingId

  const result = await recordRsvp({ ...parsed.data, weddingId: access.weddingId })  // 3. MUTATE
  if (!result.ok) return result.error

  await emit('rsvp.submitted', result.event)               // 4. EMIT domain event (after commit)
  revalidateTag(cacheTag.rsvpStats(access.weddingId))      // 5. REVALIDATE cache/UI
  return ok(result.view)
}
```

Rules baked in: authorize **after** validating shape but **before** any DB write; emit the event
**after** the transaction commits; never do slow/external work here (that's the event handler's job).

### 1.2 Result / error types (defined in `13-observability-and-errors.md`)
Distinguish **expected** outcomes (returned, typed) from **unexpected** errors (thrown, logged,
shown as generic failure). The shared shape:

```ts
type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { kind: 'invalid' | 'unauthorized' | 'not_found' | 'conflict' | 'rate_limited'; message: string; fields?: FieldErrors; retryAfterSeconds?: number } }
```
`message` is an i18n key, never a raw string. `fields` carries per-field i18n keys (on `invalid`);
`retryAfterSeconds` is the retry hint (on `rate_limited`). Never put SQL, stack traces, or
third-party errors in `message`. The full type + helpers (`ok`/`invalid`/`unauthorized`/`notFound`/
`conflict`/`rateLimited`) and `FieldErrors` live in `13-observability-and-errors.md` (canonical).

### 1.3 Server module layout (per feature)
```
features/<x>/server/queries.ts    // reads; each fn takes weddingId; returns typed DTOs
features/<x>/server/mutations.ts  // writes; pure data ops; no auth, no events (callers do those)
features/<x>/server/actions.ts    // the pipeline above; 'use server'
features/<x>/events/<event>.ts    // one idempotent handler per subscribed event
features/<x>/schema/<table>.ts    // drizzle tables owned by this feature
features/<x>/validation.ts        // zod schemas; types via z.infer
features/<x>/types.ts             // public types (derive from zod/drizzle where possible)
features/<x>/components/*.tsx      // server by default; 'use client' pushed leafward
```
`server/` modules are **server-only** (`import 'server-only'`). UI never imports the Drizzle client.

### 1.4 Naming (recap of `/CLAUDE.md`, enforced by Biome where possible)
- Files `kebab-case.ts(x)`; components export `PascalCase`.
- Named arrow exports only. No default exports — **except** the framework-mandated Next.js
  route-segment / config files (`page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`, `not-found.tsx`,
  `route.ts`, `middleware.ts`, `next.config.ts`, etc.) which *require* a default export. These are the
  **only** sanctioned exception, whitelisted via a Biome `overrides` block (see `02`). No barrel/
  `index.ts` re-export files.
- Destructure object args at **3+** params; 1–2 may be positional.
- Positive booleans (`isConfirmed`, `hasGuests`, `canEditWedding`). Extract conditions into named
  consts before branching. Functions are verbs; values are nouns. No non-domain abbreviations.
- DB identifiers `snake_case`; TS identifiers `camelCase`; Drizzle maps between them explicitly.

---

## 2. Identity & roles

- **Principal** = the authenticated subject of a request. It is exactly one of:
  - a **`user`** (account holder) — role on a given wedding is `newlywed` or `planner`, via a
    `wedding_members` row; or
  - a **`guest`** — no account; a magic-link session bound to one `guests` row → one wedding.
- `wedding_members` contains **only users** (newlywed/planner). **Guests are never members**; their
  access derives from their `guests` row reached through a magic-link session.
- The central check is `authorize({ principal, weddingId, capability })` (see `07-auth-sessions-and-rbac.md`).

### RBAC capability × role matrix (canonical)
`O` = own/all weddings they belong to · `S` = self-scoped only · `—` = denied.

| Capability | newlywed | planner | guest |
|---|:--:|:--:|:--:|
| `wedding.create` | O | O | — |
| `wedding.edit` / `wedding.publish` | O | O | — |
| `wedding.delete` | O | O | — |
| `member.manage` (invite co-owner/planner) | O | O | — |
| `guest.manage` (CRUD, import/export) | O | O | — |
| `rsvp.viewAll` | O | O | — |
| `rsvp.submitOwn` | — | — | S |
| `menu.manage` | O | O | — |
| `menu.chooseOwn` | — | — | S |
| `table.manage` | O | O | — |
| `vendor.manage` / `vendor.viewFinancials` | O | O | — |
| `accommodation.manage` | O | O | — |
| `accommodation.viewOwn` | — | — | S |
| `timeline.manage` | O | O | — |
| `timeline.viewPublic` | O | O | S |
| `budget.manage` | O | O | — |
| `gallery.moderate` | O | O | — |
| `gallery.upload` / `gallery.viewFeed` | O | O | S |
| `registry.manage` | O | O | — |
| `registry.contribute` | — | — | S |
| `analytics.view` | O | O | — |
| `ai.use` | O | O | — |
| `crm.*` (clients, tasks, team, revenue) | — | O | — |
| `venue.save` (saved venues) | O | O | — |

> `venue` *directory browsing* (read of the global catalog) is allowed to any authenticated user;
> saving a venue to a wedding requires membership on that wedding.
> Planner pro-tier (`crm.*`, org/team) detailed in `32-planner-crm.md`.

---

## 3. Table registry

Owning file defines columns; everyone else references by name. All tenant tables carry `wedding_id`
and an index on it. `created_at`/`updated_at` (timestamptz) on every table unless noted.

### Identity & tenancy — `01-data-model.md`, `07`, `08`
| Table | Purpose |
|---|---|
| `users` | Account holders (newlyweds, planners). `email` citext unique, `password_hash` (argon2id), `name`, `locale`. **No guests here.** |
| `weddings` | Tenant root. `slug` unique, `couple_names`, `event_date`, `default_locale`, `currency` (single operating currency, default `RON` — see `01 §6`), `status` (`draft`/`published`/`archived`), `visibility`, `created_by`, `organization_id`? (pro tier). |
| `wedding_members` | `user_id` × `wedding_id` × `role` (`newlywed`/`planner`), `invited_by`. Unique (user_id, wedding_id). |
| `magic_links` | Issued guest tokens: `token_hash`, `wedding_id`, `guest_id`, `purpose` (`rsvp`/`gallery`/`info`/`all`), `expires_at`, `used_at`, `issued_to`. Single-use audit; Redis backs rate limits. |

> **Sessions are NOT a table** — session state lives in Redis (see §5).

### Guests & RSVP — `01-data-model.md` (frozen), `15`, `16`
| Table | Purpose |
|---|---|
| `guest_groups` | The **invitation unit / household**. One magic link per group. `label`, `primary_contact_*`, `invitation_code`, `invited_headcount`, `notes`. |
| `guests` | An **individual**. `guest_group_id`, `first_name`, `last_name`, `phone`, `email`, `age_band` (`adult`/`child`), `is_primary_contact`, `is_attending` (nullable until RSVP), `table_id`?, `menu_id`?, `dietary`, `notes`. |
| `rsvps` | The **household-level response**. One per `guest_group_id`. `status` (`pending`/`confirmed`/`declined`), `responded_at`, `message`, `needs_accommodation`, `needs_transport`, `source`. |

### Menu — `17`
| `menus` | `name`, `kind` (`standard`/`vegetarian`/`vegan`/`child`/`custom`), `description`, `is_active`. Selection is `guests.menu_id`. |

### Wedding website — `18`
| `wedding_pages` | Per-wedding public-site config (1:1 with `weddings`): `template` (`page_template`), theme, publish flags. |
| `wedding_page_sections` | Reorderable site sections: `type` (`page_section_type`), `sort_order`, `is_visible`, per-locale authored content (JSONB). |

### Seating — `20`
| `tables` | `name`, `shape` (`round`/`rectangle`/`custom`), `capacity`, `kind` (`regular`/`couple`/`vip`), `position_x`, `position_y`, `rotation`, `notes`. Assignment is `guests.table_id` (+ optional `seat_number`). |

### Vendors — `21`
| `vendors` | `category` (enum, see §7), `name`, `contact_person`, `phone`, `email`, `website`, `contract_value_minor`, `currency`, `notes`. |
| `vendor_payments` | `vendor_id`, `kind` (`advance`/`installment`/`final`), `amount_minor`, `currency`, `due_date`, `paid_at`, `status` (`planned`/`paid`/`overdue`). |
| `vendor_documents` | `vendor_id`, `kind` (`contract`/`invoice`/`receipt`), `storage_key`, `filename`, `content_type`, `size`, `uploaded_by`. Uses `10-media-and-storage.md`. |

### Accommodation — `22`
| `accommodations` | `type` (`hotel`/`airbnb`/`guest_house`/`apartment`), `name`, `address`, `lat`, `lng`, `contact_*`, `capacity`, `check_in_instructions`. |
| `rooms` | `accommodation_id`, `name`, `capacity`, `notes`. |
| `room_assignments` | `accommodation_id`, `room_id`?, `guest_group_id` (default) or `guest_id`, `check_in` (date), `check_out` (date), `occupancy`, `status`. |

### Gallery / feed — `25`
| `photos` | `uploaded_by_guest_id`?, `storage_key`, `thumbnail_key`, `type` (`photo`/`video`), `content_type`, `size`, `width`, `height`, `duration`, `status` (`pending`/`approved`/`rejected`), `caption`, `approved_by`, `approved_at`. |
| `gallery_exports` | `wedding_id`, `status` (`requested`/`building`/`ready`/`failed`), `storage_key`, `requested_by`, `expires_at`. ZIP export job output. |
| `gallery_settings` | `wedding_id` (1:1), `moderation_mode` (`gallery_moderation_mode`: `auto`/`manual`), upload limits. Per-wedding feed policy (kept off the frozen `weddings` table per `01 §8`). |

### Timeline — `23`
| `timeline_events` | `title`, `starts_at` (timestamptz) or `time_of_day`, `duration_minutes`, `description`, `kind`, `visibility` (`public`/`planner_only`), `sort_order`. |

### Budget — `24`
| `budget_categories` | `name`, `planned_minor`, `currency`, `sort_order`. |
| `budget_items` | `budget_category_id`, `name`, `planned_minor`, `actual_minor`, `vendor_id`? (links actuals to vendor payments), `notes`. |

### Registry — `27`
| `registry_items` | `kind` (`cash`/`gift`/`honeymoon_fund`), `title`, `description`, `target_minor`?, `received_minor`, `url`?, `image_key`?, `status`, `sort_order`. |
| `registry_contributions` | `registry_item_id`, `guest_id`?, `amount_minor`, `message`, `status`. Payment rail deferred (D8). |

### Messaging & campaigns — `09`, `19`, `26`
| `message_templates` | `wedding_id`? (null = global default), `key`, `locale`, `channel` (`whatsapp`/`email`), `subject`?, `body`. AI can generate these. |
| `campaigns` | `type` (`save_the_date`/`invitation`/`reminder`/`custom`), `channel`, `status` (`draft`/`scheduled`/`sending`/`sent`), `scheduled_for`, `template_key`, `audience` (filter), `created_by`. |
| `reminder_rules` | `wedding_id`, `offset_days` (60/30/14/7) **or** `absolute_at`, `channel`, `audience`, `is_enabled`. Worker schedules sends from `event_date`. |
| `messages` | Per-recipient delivery record. `campaign_id`?, `guest_group_id`?/`guest_id`?, `channel`, `provider`, `provider_message_id`, `status` (`queued`/`sent`/`delivered`/`failed`/`bounced`), `error`?, `sent_at`, `delivered_at`. |

### Discovery — `28`
| `venues` | **GLOBAL, cross-tenant catalog (NOT wedding-scoped).** `name`, `type`, `city`, `address`, `lat`, `lng`, `capacity_min`, `capacity_max`, `price_band`, `is_indoor`, `is_outdoor`, `rating`. |
| `saved_venues` | `wedding_id`, `venue_id`, `notes`, `saved_by`. The wedding-scoped join. |

### AI — `30`, `31`
| `ai_generations` | `kind` (`invitation_text`/`story`/`rsvp_questions`/`website_copy`/`faq`/`reminder_message`), `prompt`, `params`, `output`, `model`, `created_by`, `status`. |
| `attendance_predictions` | `computed_at`, `expected_attendance`, `no_show_probability`, `meal_estimates` (jsonb), `accommodation_estimate`, `model`, `inputs_hash`. Snapshot. |

### Planner CRM (pro tier) — `32`
| `organizations` | Agency. `name`, `owner_user_id`. Weddings may belong to an org. |
| `organization_members` | `organization_id` × `user_id` × `org_role` (`owner`/`member`). |
| `crm_clients` | `organization_id`, couple/contact info, `wedding_id`? (linked wedding). |
| `crm_tasks` | `organization_id`, `wedding_id`?/`client_id`?, `title`, `due_date`, `status`, `assignee_user_id`, `notes`. |
| `crm_notes` | Internal notes on a client/wedding. |
| `org_vendor_directory` | Reusable cross-wedding vendor list, copyable into a wedding's `vendors`. |

### Analytics — `29`
| `analytics_snapshots` | `wedding_id`, `metric`, `value` (numeric/jsonb), `computed_at`. Optional persistence; hot path is Redis-cached aggregates recomputed on events. |

---

## 4. Domain event registry

Names are `<aggregate>.<pastTenseAction>`. The typed registry (name → Zod payload) lives in
`06-event-bus-and-registry.md`; emitting an unregistered/mistyped event is a compile error.
Every payload includes `weddingId` (except the global-catalog ones, noted).

| Event | Emitted by | Primary handlers (idempotent) |
|---|---|---|
| `wedding.created` | 14/08 | analytics seed, default templates/timeline seed |
| `wedding.published` | 18 | warm public-site cache, notify members |
| `member.invited` | 14 | send member invite email |
| `guest.imported` | 15 | dedupe/normalize, recount stats |
| `guest.added` / `guest.updated` | 15 | invalidate rsvp-stats cache |
| `guest.invited` | 19 | enqueue invitation send (messaging) |
| `invitation.sent` | 19 | mark `messages`, bump analytics |
| `magiclink.issued` | 07/19 | audit; rate-limit accounting |
| `magiclink.verified` | 07 | audit; create guest session |
| `rsvp.submitted` / `rsvp.updated` | 16 | invalidate rsvp/menu/analytics caches; recompute meal & seating counts; trigger prediction refresh |
| `reminder.scheduled` | 19 | enqueue delayed/repeatable job |
| `reminder.due` | worker (timer) | resolve audience, enqueue sends |
| `reminder.sent` | 19 | mark `messages` |
| `savethedate.sent` | 26 | mark `messages`, analytics |
| `photo.uploaded` | 25 | media processing (thumbnail, transcode), moderation routing |
| `photo.approved` / `photo.rejected` | 25 | invalidate feed cache |
| `gallery.export_requested` | 25 | build ZIP job |
| `gallery.export_ready` | worker | notify requester |
| `vendor.payment_recorded` | 21 | recompute budget actuals, analytics |
| `vendor.document_uploaded` | 21 | virus scan / validate |
| `accommodation.assigned` | 22 | occupancy recount, analytics |
| `budget.updated` | 24 | analytics |
| `registry.contribution_received` | 27 | update `received_minor`, notify couple |
| `ai.generation_requested` | 30 | run AI job (worker) |
| `ai.generation_completed` | worker | persist `ai_generations`, notify |
| `analytics.rollup_due` | 29/timer | recompute + cache snapshots |
| `org.created` / `org.member_invited` | 32 | seed org; send team-invite email (`09`) |
| `crm.client_created` / `crm.client_updated` | 32 | calendar/analytics cache |
| `crm.task_created` / `crm.task_updated` | 32 | calendar cache |
| `crm.note_added` | 32 | audit |
| `crm.revenue_recorded` | 32 | invalidate revenue cache; refresh agency totals |
| `crm.wedding_linked` | 32 | bump org calendar cache (also carries `weddingId`) |
| `crm.vendor_copied` | 32 | audit (also carries `weddingId`, new `vendorId`) |

> A handler that does heavy/external work enqueues a **follow-up job** on the right specialized
> queue (§4 queues) rather than doing it in the event handler synchronously.
> **Org/CRM events (`org.*`, `crm.*`) are org-scoped** — their payloads carry `organizationId`
> (not `weddingId`), except the two bridge events noted above which carry both.

---

## 5. Queues & Redis namespaces

### BullMQ queues
| Queue | Work |
|---|---|
| `events` | Domain-event fan-out: job name = event name; payload = event payload. Subscribers handle. |
| `messaging` | Email/WhatsApp sends, invitation/reminder/save-the-date dispatch. |
| `media` | Image/video processing, thumbnails, moderation, ZIP export. |
| `ai` | Text generation, attendance prediction. |
| `analytics` | Rollups / snapshot recomputation. |
| `maintenance` | TTL cleanup, expired-link/expired-export sweeps, repeatable schedulers. |

### Redis key convention — `ourhappymoment:<domain>:<scope>:<id>` (every key has a TTL)
| Pattern | Purpose | TTL guidance |
|---|---|---|
| `ourhappymoment:session:<sessionId>` | User account session (sliding) | sliding, e.g. 30d cap / 7d idle |
| `ourhappymoment:guestsession:<sessionId>` | Guest magic-link session | short, e.g. event window |
| `ourhappymoment:cache:wedding-site:<slug>` | Rendered public-site data | hours; invalidate on publish/edit |
| `ourhappymoment:cache:rsvp-stats:<weddingId>` | RSVP tallies | minutes; invalidate on rsvp/guest writes |
| `ourhappymoment:cache:menu-summary:<weddingId>` | Meal counts | minutes; invalidate on rsvp/menu writes |
| `ourhappymoment:cache:analytics:<weddingId>:<metric>` | Dashboard aggregates | minutes; invalidate on relevant events |
| `ourhappymoment:cache:timeline:<weddingId>` | Public schedule | hours; invalidate on timeline writes |
| `ourhappymoment:cache:registry:<weddingId>` | Public registry items + progress | hours; invalidate on item/contribution writes |
| `ourhappymoment:cache:gallery-feed:<weddingId>` | Approved photo/video feed page | minutes; invalidate on approve/reject |
| `ourhappymoment:cache:save-the-date:<slug>` | Save-the-date landing data | hours; invalidate on edit |
| `ourhappymoment:cache:crm-revenue:<organizationId>` | Agency revenue totals (pro tier) | minutes; invalidate on revenue writes |
| `ourhappymoment:cache:crm-calendar:<organizationId>` | Cross-wedding org calendar (pro tier) | minutes; invalidate on task/wedding changes |
| `ourhappymoment:ratelimit:<action>:<key>` | Token buckets (magic-link issue/verify, rsvp submit, upload, ai) | per-window |
| `ourhappymoment:lock:<resource>` | Idempotency / single-flight locks | seconds |

The matching Next.js cache tags (`revalidateTag`) use a parallel `cacheTag.*` helper named after
the same scopes (see `04-redis-cache-and-ratelimit.md`).

---

## 6. Route map

### Public (guest-facing, near-static, cacheable) — `app/(public)/...`
| Path | Purpose | Auth |
|---|---|---|
| `/[weddingSlug]` | Wedding website / digital invitation | public (published) |
| `/[weddingSlug]/rsvp` | RSVP form (also reachable from magic link) | guest session or public+code |
| `/[weddingSlug]/gallery` | Guest photo feed + upload | guest session |
| `/[weddingSlug]/registry` | Gift registry (cash/gift/honeymoon fund) + contribute | public (published) / guest session |
| `/[weddingSlug]/accommodation` | Accommodation info for guests | guest session |
| `/[weddingSlug]/save-the-date` | Save-the-date landing | public/coded |
| `/i/[token]` | **Magic-link entry** → verify → guest session → redirect | token |

### Authenticated app — `app/(app)/...`
| Path | Purpose |
|---|---|
| `/login`, `/register` | Account auth |
| `/dashboard` | planner: weddings list + upcoming; newlywed: their wedding |
| `/weddings/[weddingId]` | Wedding overview |
| `/weddings/[weddingId]/guests` · `/rsvp` · `/menu` · `/tables` · `/vendors` · `/accommodation` · `/timeline` · `/budget` · `/gallery` · `/website` · `/invitations` · `/analytics` · `/ai` · `/settings` | Management surfaces |
| `/crm` · `/crm/clients` · `/crm/tasks` · `/crm/calendar` · `/crm/team` · `/crm/vendors` · `/crm/revenue` | Planner pro tier |

### API route handlers — `app/api/...`
| Path | Purpose |
|---|---|
| `/api/uploads/sign` | Issue scoped upload target (signed) |
| `/api/uploads/complete` | Confirm + enqueue media processing |
| `/api/webhooks/whatsapp` | Delivery/status callbacks |
| `/api/webhooks/email` | Delivery/bounce callbacks |
| `/api/webhooks/payments` | Registry contributions (when D8 resolved) |

> Every id/slug/token in a route is **attacker-controlled**. Resolve and re-authorize server-side
> on every request — never trust the URL.

---

## 7. Shared enums (define once; reuse via Drizzle `pgEnum` + Zod `z.enum`)

| Enum | Values |
|---|---|
| `wedding_status` | `draft` · `published` · `archived` |
| `member_role` | `newlywed` · `planner` |
| `rsvp_status` | `pending` · `confirmed` · `declined` |
| `age_band` | `adult` · `child` |
| `menu_kind` | `standard` · `vegetarian` · `vegan` · `child` · `custom` |
| `table_shape` | `round` · `rectangle` · `custom` |
| `table_kind` | `regular` · `couple` · `vip` |
| `vendor_category` | `photography` · `videography` · `dj_band` · `photo_booth` · `sweet_corner` · `candy_bar` · `flowers` · `decor` · `hotel` · `airbnb` · `transportation` · `fireworks` · `cake` · `planner` · `makeup` · `hair` · `other` |
| `payment_kind` | `advance` · `installment` · `final` |
| `payment_status` | `planned` · `paid` · `overdue` |
| `accommodation_type` | `hotel` · `airbnb` · `guest_house` · `apartment` |
| `media_type` | `photo` · `video` |
| `moderation_status` | `pending` · `approved` · `rejected` |
| `timeline_kind` | `ceremony` · `welcome_drinks` · `dinner` · `first_dance` · `cake` · `bouquet_toss` · `custom` |
| `channel` | `whatsapp` · `email` |
| `campaign_type` | `save_the_date` · `invitation` · `reminder` · `custom` |
| `message_status` | `queued` · `sent` · `delivered` · `failed` · `bounced` |
| `registry_kind` | `cash` · `gift` · `honeymoon_fund` |
| `registry_item_status` | `active` · `hidden` · `archived` |
| `registry_contribution_status` | `pending` · `confirmed` · `cancelled` |
| `venue_type` | `restaurant` · `wedding_venue` · `event_hall` · `garden` · `hotel` |
| `venue_price_band` | `budget` · `moderate` · `premium` · `luxury` |
| `page_template` | `classic` · `modern` · `minimal` · `floral` |
| `page_section_type` | `hero` · `story` · `countdown` · `event_details` · `schedule` · `dress_code` · `gifts` · `accommodation` · `faq` · `contact` |
| `room_assignment_status` | `planned` · `confirmed` · `cancelled` |
| `gallery_moderation_mode` | `auto` · `manual` |
| `timeline_visibility` | `public` · `planner_only` |
| `vendor_document_kind` | `contract` · `invoice` · `receipt` |
| `ai_generation_kind` | `invitation_text` · `story` · `rsvp_questions` · `website_copy` · `faq` · `reminder_message` |
| `ai_generation_status` | `queued` · `generating` · `ready` · `applied` · `failed` |
| `org_role` | `owner` · `member` |
| `crm_client_status` | `lead` · `active` · `closed` |
| `crm_task_status` | `todo` · `in_progress` · `done` |
| `locale` | `ro` · `en` (then `de` · `it` · `fr`) |

Keep enum values stable — they appear in the DB. Add values; don't rename.
