# 26 — Save The Date  (project-features.md #16)

> Goal: a pre-invitation **save-the-date** sent over **WhatsApp + email** before the formal
> invitation launch, plus a minimal, cacheable **public landing page**. Thin layer: it configures
> and sends a `save_the_date` campaign (reusing `19`) through the send primitive (`09`), and renders
> the landing — it defines no new tables of its own.

## Status & dependencies
- Phase 5. Depends on: `19-invitations-and-reminders.md` (reuses `campaigns` + `resolveAudience` +
  `createCampaign`), `09-messaging-and-notifications.md` (the `enqueueSend` primitive, providers,
  `messages`, `message_templates`, delivery tracking), `15` (audience = guest groups + invitation
  codes), `08` (tenancy/slug), `11` (locale), `12` (UI/a11y). Mirrors the near-static public pattern
  of `18-wedding-website.md`.
- Blocks: none.
- Decisions gating: **D10** (Meta verification + WhatsApp template approval) gates WhatsApp go-live —
  state it in the go-live checklist. **D2/D3** vendors locked behind interfaces (`09`).

## Golden rules in focus
- **Reuse, don't redefine:** campaigns/audience from `19`; send/track from `09`. No parallel machinery.
- Fan-out to recipients is a **background job** (`09`); the web request only enqueues. **Idempotent**
  sends — never double-send a group within a campaign.
- The landing page is **near-static**: Server Component, cached, no client JS beyond an optional leaf.
- `guest.manage` to send; everything scoped to `weddingId` resolved server-side.

## What this file OWNS vs reuses
- **Reuses (does NOT define):** `campaigns` (type `save_the_date`), `messages`, `message_templates`,
  `resolveAudience`, `createCampaign`/`scheduleCampaign`, `enqueueSend`, the send pipeline + throttle.
- **Adds (the only new code):** `sendSaveTheDateAction`, the public landing query + page, the landing
  cache key, and a `save_the_date` message-template key.
- **Key difference from `19`:** save-the-date is **pre-RSVP**, so it issues **no** per-recipient magic
  link (`07`). The template's link variable is the **public landing URL**; for pre-publish reach it
  carries the group's `invitation_code` (`15`) as a `?code=` param — not a magic-link token.

## User stories / acceptance scenarios
- As a couple/planner, I can **send a save-the-date** to selected guest groups via **WhatsApp** and/or
  **email** so guests reserve the date before formal invitations go out.
- I can **preview** the localized message (per recipient locale) before sending, and see **delivery
  status** per recipient (from `messages`, via `09`/`19`).
- Re-sending the same campaign does **not** double-message a group already sent.
- As a guest (or anyone with the link), I can open the **save-the-date landing page** showing the
  **couple**, the **date**, a short **teaser**, and an optional **"add to calendar"** — fast on mobile.

## Data model (Drizzle)
- **Owns zero new tables.** Uses `campaigns` with `type = 'save_the_date'` (owned by `19`; enum
  `campaign_type`, `00 §7`) and `messages` + `message_templates` (owned by `09`). No save-the-date
  settings/teaser table — landing copy comes from `weddings` + i18n (custom copy later via `18`).
- Landing reads existing columns only: `weddings.couple_names`, `event_date`, `default_locale`,
  `status`/`visibility`, `slug`. No guest PII reaches the page.
- New template key `save_the_date` in `message_templates` (per locale × channel), seeded as a global
  default (`wedding_id` null) alongside the other defaults; overridable per wedding.

## Validation (Zod)
- `sendSaveTheDateSchema` — `{ channels: z.array(channelSchema).min(1), audience: audienceSchema,
  templateKey: z.literal('save_the_date'), scheduledFor: z.date().optional() }`. `audienceSchema` and
  `channelSchema` are reused from `19`/`00`.
- `landingParamsSchema` — `{ weddingSlug: z.string(), code: z.string().optional() }`; `code` is the
  group `invitation_code` (`15`) used only for pre-publish access. Types via `z.infer`.

## Server layer (`features/save-the-date/server/`)
- `queries.ts`:
  - `getSaveTheDateLanding({ weddingSlug, code })` — read-through cache (`cache:save-the-date`);
    returns couple names, event date (timezone-aware), localized teaser inputs, calendar fields.
    Resolves visibility (below); never returns guest PII. `weddingId`-scoped by slug lookup.
- `mutations.ts`: none owned — campaign rows are created via `19`'s `createCampaign`/`scheduleCampaign`.
- `actions.ts`:
  - `sendSaveTheDateAction` (pipeline `00 §1.1`): validate (`sendSaveTheDateSchema`) → authorize
    `guest.manage` (server-resolved `weddingId`) → `createCampaign({ type: 'save_the_date', ... })`
    (`19`) → `resolveAudience` (`19`) → for each recipient × channel, build the landing URL (with
    `invitation_code`) and call `enqueueSend` (`09`) with a **deterministic jobId**
    (`send:<campaignId>:<guestGroupId>:<channel>`) → mark campaign `sending`. **Idempotent:** skip any
    group already `sent`/`delivered` for this campaign (check `messages`, mirroring `19`).

## Events
- Emit: `savethedate.sent` (`00 §4`) — set by `09`'s pipeline as the caller's event for this campaign.
- Consume: `savethedate.sent` handler marks `messages` + bumps analytics (mirrors `19`'s
  `invitation.sent` handler). Idempotent, isolated, never throws back to the request.

## Background jobs
- No new queue or job: sends run on the **`messaging`** queue through `09`'s pipeline (render →
  throttle → provider → record `messages` → emit `savethedate.sent`). Optional `scheduledFor` uses a
  **delayed** job with the same deterministic jobId so re-scheduling can't double-send.

## Caching
- **New (add to `00 §5`):** `ourhappymoment:cache:save-the-date:<slug>` (TTL hours; mirrors
  `cache:wedding-site`) + `cacheTag.saveTheDate(slug)`. Invalidated on wedding edit/publish/date-change
  (same write paths as the public site, `18`). Delivery status reads `messages` live (no cache), as `19`.

## Routes & UI
- Public landing: `/(public)/[weddingSlug]/save-the-date` (`00 §6`) — **Server Component**,
  cache-backed. Shows couple + formatted date + teaser + optional **add-to-calendar** (.ics from a pure
  helper; `'use client'` only on that leaf if interactive). No new app route — the couple triggers
  sends from the existing invitations surface (`/(app)/weddings/[weddingId]/invitations`, `19`), which
  renders the save-the-date composer (channels, audience, preview, status).
- States: loading (Suspense shell), not-found/unpublished-without-code (generic), success.

## i18n
- Namespace `saveTheDate.*` for UI; **message bodies come from `message_templates`** per locale (not
  the UI catalog), rendered in each recipient's resolved locale (`09`/`11`). Landing `lang` set per the
  wedding locale; date/number formatting localized at render. No hard-coded user-facing strings.

## Security & authorization
- `sendSaveTheDateAction` authorizes `guest.manage`; `weddingId` resolved server-side, never from the
  URL. The landing slug + `?code=` are **attacker-controlled**: re-validate the slug; treat `code` as a
  low-privilege pre-publish gate (reveals public teaser data only, never PII or another wedding's
  data). Published → fully public; unpublished → require a valid `invitation_code`. Sends respect
  provider rate limits (`messaging`, `09`); no cross-wedding recipient leakage; no internal errors leak
  to guests.

## Accessibility
- Landing: semantic headings, AA contrast, real labels on the add-to-calendar control; honor
  `prefers-reduced-motion` for any countdown/hero. Composer (in `19`'s surface): channel/audience
  controls labeled and keyboard-operable; send progress + failures announced (`aria-live`); status
  pills text+icon, not color alone.

## Performance
- Landing is server-rendered + cache-backed (near-static), minimal client JS, `next/image` for any
  hero. Sends are fully async/batched in the worker; the UI enqueues and streams status — no
  per-recipient work in the request.

## Testing
- Unit: landing URL construction (slug + `invitation_code` param, correct locale); .ics calendar
  helper (UTC event date → correct VEVENT); deterministic jobId derivation.
- Integration (providers mocked via `09`): send save-the-date → one `messages` row per group per
  channel, `savethedate.sent` emitted; re-send same campaign → no duplicate; landing renders published
  (public) and unpublished-with-valid-code, and is denied without a code.
- Authorization: a non-member / guest principal cannot trigger `sendSaveTheDateAction`.

## Implementation steps
1. Seed the `save_the_date` `message_templates` defaults (ro/en × whatsapp/email) via `09`.
2. Zod schemas (`sendSaveTheDateSchema`, `landingParamsSchema`) + `z.infer` types.
3. `getSaveTheDateLanding` query (cache-backed, visibility/code logic, no PII) + the .ics helper.
4. `sendSaveTheDateAction` — reuse `createCampaign` + `resolveAudience` (`19`) + `enqueueSend` (`09`);
   idempotent, deterministic jobIds; emit `savethedate.sent` (handler marks `messages` + analytics).
5. Public landing page `/(public)/[weddingSlug]/save-the-date` (Server Component) + composer entry on
   the `19` invitations surface.
6. Add `cache:save-the-date:<slug>` to `00 §5` + invalidate on wedding edit/publish/date-change.
7. Tests (above).

## Definition of done
- Inherits `README.md §6`. Plus: a `save_the_date` campaign sends over WhatsApp + email with no
  duplicate sends, emits `savethedate.sent`, and shows per-recipient delivery status (via `09`/`19`);
  the public landing renders fast (cache-backed) with couple/date/teaser/add-to-calendar, public when
  published and code-gated otherwise; **no magic link issued** and **no new table defined** (reuses
  `campaigns`/`messages`/`message_templates`); the new landing cache key lives in `00 §5`; D10 noted in
  the go-live checklist.

## Out of scope / future
- Custom landing copy/theme (handled by the wedding-website editor, `18`), RSVP from the save-the-date
  (RSVP is `16`, post-invitation), two-way WhatsApp, A/B testing (`33`). Reminder cadence belongs to
  `19`.
