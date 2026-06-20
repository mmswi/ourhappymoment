# 19 — Invitations & Reminders  (project-features.md #5)

> Goal: deliver magic-link invitations over **WhatsApp/email**, and run **automatic reminder
> campaigns** (60/30/14/7 days before + custom). Orchestration on top of the shared messaging infra.

## Status & dependencies
- Phase 3. Depends on: `09-messaging-and-notifications.md` (the send primitive, providers,
  `messages`, `message_templates`), `07` (magic-link issuance, scoped/TTL'd), `15` (audience =
  guest groups), `05`/`06` (delayed/repeatable jobs + events), `08`, `11`.
- Blocks: `26-save-the-date` reuses this campaign machinery.
- Decisions gating: **D10** (WhatsApp template approval / Meta business verification) gates WhatsApp
  go-live; **D2/D3** vendors locked (Resend/Meta) behind interfaces. State D10 in any go-live checklist.

## Golden rules in focus
- Fan-out to many recipients is a **background job**; the web request only enqueues.
- Idempotent sends (never double-invite/double-remind); rate-limited issuance; magic-link scope locked
  to one wedding (`07`).
- Validate audience + payloads with Zod; authorize `guest.manage` for the couple/planner.

## User stories / acceptance scenarios
- As a couple/planner, I can **send invitations** to selected guest groups via **WhatsApp** or
  **email**, each containing that group's unique **magic link** (`/i/<token>`).
- I can preview the localized message (per recipient locale) before sending.
- I can configure **reminder rules** (defaults at 60/30/14/7 days before `event_date`, plus **custom**
  reminders) targeting an audience (e.g. only **pending** groups), and enable/disable them.
- Reminders fire automatically at the right time; already-confirmed groups can be excluded.
- I can see **delivery status** per recipient (queued/sent/delivered/failed/bounced) — from `messages`.

## Data model (Drizzle)
- Owns `campaigns` and `reminder_rules` (`00` registry):
  - `campaigns`: `type` (`invitation`/`reminder`/`custom`; `save_the_date` used by `26`), `channel`,
    `status` (`draft`/`scheduled`/`sending`/`sent`), `scheduled_for`, `template_key`, `audience`
    (a stored filter: status/family/all), `created_by`.
  - `reminder_rules`: `wedding_id`, `offset_days` (60/30/14/7) **or** `absolute_at`, `channel`,
    `audience`, `is_enabled`.
- Reference-only: `messages`, `message_templates` (owned by `09`); `guest_groups`/`guests` (`15`);
  `magic_links` (`07`).

## Validation (Zod)
- `sendInvitationsSchema` (channel, audience filter, templateKey, scheduledFor?).
- `reminderRuleSchema` (offsetDays XOR absoluteAt, channel, audience, isEnabled).
- `audienceSchema` — a typed filter resolved server-side into a concrete recipient set.

## Server layer (`features/invitations/server/`)
- `queries.ts`: `resolveAudience({ weddingId, audience })` → guest groups + primary contacts +
  per-recipient locale; `listCampaigns(weddingId)`; `getDeliveryStatus({ weddingId, campaignId })`
  (joins `messages`); `listReminderRules(weddingId)`.
- `mutations.ts`: `createCampaign`, `scheduleCampaign`, `upsertReminderRule`, `toggleReminderRule`.
- `actions.ts`:
  - `sendInvitationsAction` — authorize `guest.manage` → resolve audience → for each recipient: issue
    a scoped magic link (`07`) + enqueue a `messaging` send (`09`) → emit `guest.invited` per group →
    mark campaign `sending`. **Idempotent**: skip groups already sent for this campaign (check
    `messages`); deterministic job ids.
  - `saveReminderRulesAction` — upsert rules → (re)schedule delayed/repeatable jobs.

## Events
- Emit: `guest.invited` (per group), `reminder.scheduled`, `reminder.sent` (`00 §4`).
- Consume: `reminder.due` (the worker timer fires it) → resolve audience (exclude confirmed if
  configured) → enqueue sends via `09`; `invitation.sent`/`reminder.sent` → update campaign/`messages`.

## Background jobs (the scheduling core)
- **Invitation send:** `messaging` job per recipient (render template `09` → send → record `messages`).
- **Reminder scheduling:** on rule save and on `wedding.created`/date change, compute send times from
  `weddings.event_date` (in the wedding timezone) for each enabled `offset_days`, and enqueue
  **delayed** jobs with a **deterministic `jobId`** (`reminder:<weddingId>:<ruleId>:<fireDate>`) so
  re-saving doesn't double-schedule. Custom/absolute reminders enqueue a one-off delayed job.
- **Reminder fire:** the delayed job emits `reminder.due` → audience resolved at fire time (so newly
  confirmed guests are excluded) → per-recipient `messaging` sends.
- All idempotent; if `event_date` changes, re-derive and replace the schedule (remove stale jobIds).

## Caching
- None authoritative; delivery status reads `messages` live. Audience counts may reuse `cache:rsvp-stats`.

## Routes & UI
- `/(app)/weddings/[weddingId]/invitations` — server component: compose/send (channel, audience,
  template, preview), campaign history with per-recipient delivery status, reminder-rules editor
  (toggles for 60/30/14/7 + add custom).
- States: draft, scheduling, sending (progress), sent, partial-failure (retriable), per-recipient status.

## i18n
- Namespace `invitations.*`. Messages rendered in **each recipient's** locale via `09` templates;
  WhatsApp template names per locale (D10). No hard-coded message bodies.

## Security & authorization
- `guest.manage` for all actions; `weddingId` server-resolved. Magic links issued scoped + TTL'd +
  rate-limited (`07`). Webhook-driven status updates validated (`09`). Never expose another wedding's
  recipients or tokens. Respect provider rate limits (throttled in the `messaging` queue).

## Accessibility
- Audience selection + channel + toggles are labeled and keyboard-operable; send progress and
  failures announced (`aria-live`); preview is readable by SR; status pills are text+icon.

## Performance
- Sends are fully async/batched in the worker; the UI enqueues and streams status. No per-recipient
  work in the request.

## Testing
- Unit: reminder time computation from `event_date` (60/30/14/7, timezone, past-date guard); audience
  resolution (exclude confirmed); deterministic jobId derivation.
- Integration: send invitations → one magic link + one `messages` row per group, no duplicates on
  re-send; reminder scheduled → fires → excludes now-confirmed groups; date change reschedules.
- Authorization/idempotency: non-member cannot send; double-trigger sends once.

## Implementation steps
1. `campaigns` + `reminder_rules` tables + migration.
2. Zod schemas (send, reminder rule, audience).
3. `resolveAudience` + campaign/rule mutations + queries (delivery status via `messages`).
4. `sendInvitationsAction` (issue link `07` + enqueue send `09` + `guest.invited`, idempotent).
5. Reminder scheduler (delayed/repeatable, deterministic jobIds, reschedule on date change) +
   `reminder.due` handler (audience at fire time) — unit-test the time math.
6. UI: compose/send + campaign history + reminder rules.
7. Tests (above).

## Definition of done
- Inherits `README.md §6`. Plus: invitations send via WhatsApp/email with per-group magic links, no
  duplicates; reminder rules (60/30/14/7 + custom) schedule from `event_date`, fire on time, exclude
  confirmed, and reschedule on date change; delivery status visible; D10 noted in the go-live checklist.

## Out of scope / future
- Two-way WhatsApp conversations / guest chat (`33`), A/B message testing, drip sequences beyond
  reminders. Save-the-date (pre-invitation) is `26` (reuses this machinery).
