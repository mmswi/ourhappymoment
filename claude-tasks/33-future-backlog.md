# 33 — Future Backlog  (project-features.md "Future Features")

> Unscheduled ideas captured at **stub** depth — enough to know what each is, what it builds
> on, and where it would hook in. **Not on the build plan; not estimated; not committed.**

## How to read this file

These are not task files. Each item is a 4-bullet stub: **what it is**, **builds on** (existing
file numbers + the infra/tables/events in `00-conventions-and-registry.md` it reuses), **hooks**
(rough data/event/route needs), and **risks/decisions**.

**Promotion rule (hard):** before any item is implemented, every new table, event, queue, route,
Redis key, or RBAC capability it needs **must first be added to `00-conventions-and-registry.md`**
(§3 tables, §4 events, §5 queues/keys, §6 routes, §7 enums, §RBAC matrix). Never coin a parallel
name in a feature file. New names flagged below as *(to-add-when-promoted)* do **not** exist in 00 yet.

When promoted, an item graduates to a real `NN-*.md` file using the full README §5 template and
must satisfy the cross-cutting **Definition of Done in README §6** (authz, tenancy, validation,
events/jobs, cache, i18n, a11y, security, perf, money/time, tests, code style). The golden rules in
`/CLAUDE.md` apply to every line — ESM named-arrow exports, no barrels, Zod at boundaries, authorize
server-side, `weddingId` scoping, heavy work in the worker.

---

## QR code check-in at venue

- **What:** day-of arrival scanning — a guest's QR (in their invitation/magic link) is scanned at the
  door to mark physical attendance and drive live headcount.
- **Builds on:** `15-guest-management.md` (`guests`, `guest_groups`), `07-auth-sessions-and-rbac.md`
  (`magic_links`, the `magiclink.verified` event — the QR encodes a scoped token, not a raw id),
  `16-rsvp-management.md` (`rsvps` for expected-vs-arrived).
- **Hooks:** `guests.checked_in_at` column + `checkin` queue/route for the scanner; events
  `guest.checked_in` and `checkin.session_opened` *(to-add-when-promoted)*; reuses
  `ourhappymoment:ratelimit:<action>:<key>` on the scan endpoint.
- **Risks/decisions:** offline/poor-venue-network scanning (queue scans locally, reconcile on retry —
  must stay idempotent); QR must carry a short single-purpose token, never a guessable guest id.

## Guest messaging / chat

- **What:** two-way conversation between the couple/planner and guests (and optionally guest-to-guest),
  beyond one-shot invitations.
- **Builds on:** `09-messaging-and-notifications.md` (`messages`, `message_templates`, `messaging`
  queue, WhatsApp/email adapters), magic-link guest sessions (`ourhappymoment:guestsession:<sessionId>`).
- **Hooks:** `conversations` + `conversation_messages` tables and event `guest.message_sent`
  *(to-add-when-promoted)*; new RBAC capability `message.send` (couple/planner) vs `message.reply`
  (guest, self-scoped) — add to the §RBAC matrix.
- **Risks/decisions:** real-time delivery (poll vs websockets — Node long-lived process helps) and
  abuse/rate-limiting of inbound; moderation and a per-wedding mute/block policy.

## Live wedding slideshow

- **What:** a big-screen, auto-advancing display of approved guest photos during the reception.
- **Builds on:** `25-wedding-feed-photos.md` (`photos` with `moderation_status='approved'`,
  `gallery.viewFeed`, `photo.approved` event), `10-media-and-storage.md` (thumbnails, signed media URLs).
- **Hooks:** a read-only projector route under `/[weddingSlug]/slideshow` *(to-add-when-promoted)* fed
  by the feed; reuses `ourhappymoment:cache:wedding-site:<slug>`-style cache invalidated on
  `photo.approved`. No new tables — it is a new view over existing media.
- **Risks/decisions:** only approved media may ever appear on the public screen (moderation is the
  gate); near-real-time refresh without hammering storage; `prefers-reduced-motion` for transitions.

## Digital guest book

- **What:** guests leave a short written (and optionally photo/voice) message for the couple,
  collected into a keepsake.
- **Builds on:** magic-link guest sessions, `25-wedding-feed-photos.md` (media attachments + the same
  moderation flow), `10-media-and-storage.md`.
- **Hooks:** `guestbook_entries` table (`wedding_id`, `guest_id?`, `body`, `media storage_key?`,
  `moderation_status`) and event `guestbook.entry_left` *(to-add-when-promoted)*; reuses
  `gallery.moderate` capability or a sibling `guestbook.moderate`.
- **Risks/decisions:** moderation + profanity handling before display; export to keepsake (PDF/ZIP via
  the `media` queue); i18n of guest-authored content (store as-written, don't auto-translate).

## Wedding mobile app

- **What:** a native/PWA companion (guest RSVP, feed, schedule; couple/planner monitoring) over the
  same backend.
- **Builds on:** the existing **server layer and Server Actions** — it consumes what
  `15`/`16`/`23`/`25` already expose; no new domain logic, a new client.
- **Hooks:** a stable, versioned API surface (the app can't call Server Actions directly) plus
  token-based auth bridging the Redis session/magic-link model *(to-add-when-promoted)*; push-token
  storage if push notifications are added.
- **Risks/decisions:** API contract + versioning is the real work; auth for native clients (session
  cookie vs bearer token) must preserve the one-wedding magic-link scope; app-store overhead vs PWA.

## AI seating recommendations

- **What:** suggest table assignments from household/group, relationships, age band, and capacity —
  the planner accepts/edits, never auto-applied.
- **Builds on:** `20-table-planner.md` (`tables`, `guests.table_id`, capacity validation),
  `30-ai-assistant.md` (`ai_generations`, `ai` queue, `ai.generation_requested` →
  `ai.generation_completed`, the `AiProvider` interface; provider locked = Anthropic Claude, D5).
- **Hooks:** new `ai_generations.kind` value `seating_plan` *(to-add-when-promoted)*; suggestions
  returned as a proposal the planner applies via existing `table.manage`, so capacity rules still run.
- **Risks/decisions:** output must pass the same seating-capacity validation (model can't override
  constraints); guest PII sent to the AI provider — minimize/pseudonymize the payload; cost is a
  worker-side, rate-limited job.

## Vendor marketplace

- **What:** a **cross-tenant** marketplace of bookable vendors (browse, compare, request quotes),
  beyond a single wedding's private vendor list.
- **Builds on:** `21-vendor-management.md` (`vendors`, `vendor_category` enum, `vendor_documents`),
  `28-venue-discovery.md` (the **global, non-wedding-scoped** `venues`/`saved_venues` pattern — the
  marketplace mirrors it for vendors).
- **Hooks:** global `marketplace_vendors` + `vendor_inquiries` tables and events
  `marketplace.inquiry_sent` / `marketplace.listing_published` *(to-add-when-promoted)*; like `venues`,
  directory **read** is allowed to any authenticated user, write/save requires membership.
- **Risks/decisions:** cross-tenant data lives **outside** the `weddingId` boundary — treat as a
  separate global catalog (CLAUDE.md golden rule 10 still holds for the wedding-scoped join); listing
  ownership/verification, and whether money/commission flows (ties to deferred payments, D8).

## Romanian wedding traditions planner

- **What:** a curated library of Romanian customs (e.g. *furatul miresei*, *hora*, *cununia*,
  *masa mare*) that seed the day-of timeline and surface explanations for guests.
- **Builds on:** `23-timeline-schedule.md` (`timeline_events`, `timeline_kind` enum — add tradition
  values), `30-ai-assistant.md` (AI to generate descriptions/order suggestions per region).
- **Hooks:** content lives in the `i18n` catalogs (ro-first) plus optional `tradition_templates` seed
  data; extend `timeline_kind` with tradition values *(to-add-when-promoted)* rather than free-text.
- **Risks/decisions:** primarily **content + i18n** quality (regional variation across Romania), not
  heavy engineering; keep traditions translation-safe and optional (not every couple wants all of them).

## Post-wedding thank-you campaign

- **What:** after the event, send personalized thank-you messages to guests (optionally including
  photos or a gallery link).
- **Builds on:** `19-invitations-and-reminders.md` (`campaigns`, `reminder_rules`, audience filters),
  `09-messaging-and-notifications.md` (`messages`, templates, WhatsApp/email adapters, `messaging` queue).
- **Hooks:** add `thank_you` to the `campaign_type` enum and a `campaign.thank_you_sent` (or reuse
  `reminder.sent`) event *(to-add-when-promoted)*; triggered relative to `event_date` via the same
  delayed-job scheduling as reminders.
- **Risks/decisions:** trigger timing (auto N days after the wedding vs manual send); only message
  guests who attended/RSVPed (audience filter correctness); WhatsApp template re-approval (D10).

## Anniversary reminders

- **What:** yearly nudge to the couple (and optionally a re-engagement touch) on their wedding
  anniversary.
- **Builds on:** `19-invitations-and-reminders.md` (`reminder_rules` with `absolute_at`),
  `05-queue-and-worker.md` (BullMQ **repeatable/delayed** jobs; the `maintenance` queue scheduler).
- **Hooks:** a repeatable yearly schedule computed from `weddings.event_date`, plus event
  `anniversary.due` *(to-add-when-promoted)* handled like `reminder.due`; reuses the `messaging` queue
  to actually send.
- **Risks/decisions:** scheduling across years/timezones (anniversaries recur — repeatable job must be
  reliable and idempotent); opt-out/consent for a post-product-lifecycle message; light marketing-vs-
  spam line.

---

> **Positioning:** this backlog is what turns the platform from an invitation website into a
> **"Wedding Operating System"** — a scope large enough that local competitors can't easily replicate
> it. Items here are deliberately deferred, not dropped; promote them one at a time, schema-first
> (00 before code), under the same quality bar as everything else.
