# 09 — Messaging & Notifications (shared infra)

> Goal: the **shared** outbound-messaging layer — email + WhatsApp providers behind interfaces,
> locale-aware templating, a single idempotent send pipeline, and delivery tracking. Invitations
> (`19`), reminders (`19`), and save-the-date (`26`) all sit on this. Worker-only.

## Status & dependencies
- Phase 1 (foundation / shared infra). Depends on: `05` (the `messaging` queue + worker), `07`
  (magic-link issuance to embed in messages), `04` (rate limiting/throttle), `11` (locale), `13`
  (errors/logging), `02` (provider env/secrets).
- Blocks: `19-invitations-and-reminders.md`, `26-save-the-date.md`.
- Decisions gating: **D2** email = Resend, **D3** WhatsApp = Meta Cloud API (both locked, behind
  interfaces). **D10** (Meta business verification + WhatsApp template approval) gates WhatsApp
  go-live — state it wherever sends are enabled.

## Golden rules in focus
- All external calls run **only in the worker**, wrapped with timeouts + explicit failure handling.
- Fan-out to recipients is a job; the web request only enqueues.
- Handlers are **idempotent** — never double-send. Validate every job payload with Zod.

## What this file OWNS vs references
- **Owns:** the provider interfaces + adapters, `message_templates`, `messages` (delivery records),
  the send pipeline + throttling, and the inbound delivery-status webhooks.
- **References (does NOT define):** `campaigns` and `reminder_rules` (owned by `19`); `magic_links`
  (`07`); `guest_groups`/`guests` (`15`). Campaign orchestration/scheduling lives in `19`/`26`; this
  file provides the **send primitive** they call.

## Data model (Drizzle)
- `message_templates` (`00` registry): `wedding_id`? (null = global default), `key`, `locale`,
  `channel` (`whatsapp`/`email`), `subject`?, `body`. Per-locale, per-channel content; AI (`30`) can
  generate these. Unique on (`wedding_id`,`key`,`locale`,`channel`).
- `messages` (`00` registry): `wedding_id`, `campaign_id`?, `guest_group_id`?/`guest_id`?, `channel`,
  `provider`, `provider_message_id`?, `status` (`queued`/`sent`/`delivered`/`failed`/`bounced`),
  `error`?, `sent_at`?, `delivered_at`?. Index on (`wedding_id`), (`campaign_id`), (`provider_message_id`).

## Provider interfaces (vendor-agnostic; adapters worker-only)
```ts
export type EmailMessage = { to: string; subject: string; html: string; text: string; replyTo?: string }
export type SendResult = { ok: true; providerMessageId: string } | { ok: false; error: string; isRetryable: boolean }
export type EmailProvider = { send: (message: EmailMessage) => Promise<SendResult> }      // → resendEmailProvider
export type WhatsAppProvider = {                                                          // → metaWhatsAppProvider
  sendTemplate: (input: { to: string; templateName: string; locale: LocaleCode; variables: Record<string, string> }) => Promise<SendResult>
}
```
- Feature code depends on `EmailProvider`/`WhatsAppProvider`, never the SDK. Adapters
  (`resendEmailProvider`, `metaWhatsAppProvider`) live in `features/messaging/providers/*` and are
  imported only by the worker. Every call has a timeout + explicit failure mapping (`isRetryable`).
- WhatsApp business messaging requires **pre-approved templates** (D10) — outside the 24h session
  window only templates send; model the template name + variables, not free text.

## Validation (Zod)
- `sendMessageJobSchema` — `{ weddingId, channel, recipient, templateKey, locale, variables, campaignId?, guestGroupId?, idempotencyKey }`.
- `templateSchema`; `webhookEventSchema` per provider (validated + signature-checked).

## Server layer (`features/messaging/server/`)
- `queries.ts`: `getTemplate({ weddingId, key, locale, channel })` (falls back to global default,
  then to a base locale); `listMessages({ weddingId, campaignId })` (delivery status).
- `mutations.ts`: `upsertTemplate`; `recordMessage`/`updateMessageStatus` (the delivery ledger).
- `renderTemplate({ template, variables, locale })` — pure: interpolates couple names, event date,
  and the **magic link** (composed via `07`); localizes dates/numbers (`11`). No hard-coded strings.
- The **send primitive** other features call: `enqueueSend(input)` → puts a job on the `messaging`
  queue with a **deterministic jobId** derived from `idempotencyKey` (e.g.
  `send:<campaignId>:<guestGroupId>:<channel>`), so re-enqueue can't double-send.

## Background job — the send pipeline (`messaging` queue)
1. Parse payload (Zod). 2. **Idempotency check:** if a `messages` row for this idempotency key is
already `sent`/`delivered`, stop. 3. Resolve + render the template (locale-aware). 4. Throttle to
the provider's rate limit (`04` token bucket per provider). 5. Call the provider (with timeout).
6. `recordMessage`/`updateMessageStatus` with `provider_message_id` or error. 7. On retryable
failure, let BullMQ retry with backoff; on permanent failure mark `failed` (no retry). 8. Emit
`invitation.sent`/`reminder.sent`/`savethedate.sent` as appropriate (the caller sets which).

## Inbound webhooks (`app/api/webhooks/...`)
- `/api/webhooks/email` and `/api/webhooks/whatsapp` route handlers: **verify the provider
  signature** first, then map the event to `updateMessageStatus` (`delivered`/`bounced`/`failed`) by
  `provider_message_id`. Idempotent (same event twice → one update). Never trust unsigned payloads.

## Events
- Emit (on behalf of the caller): `invitation.sent`, `reminder.sent`, `savethedate.sent` (`00 §4`).
- Consume: `19`/`26` call `enqueueSend`; this file doesn't subscribe to domain events itself (the
  campaign features decide *who/when*; this file decides *how to send + track*).

## Caching
- None authoritative. Template lookups may be cached briefly per (`weddingId`,`key`,`locale`,`channel`).

## Security & authorization
- No direct user entry point — sends are triggered by authorized campaign actions (`19`/`26`). Webhook
  signatures verified; secrets via env only (`02`), never logged (`13` redaction — never log tokens or
  magic-link URLs in full). Respect provider rate limits. One wedding's recipients never leak to another.

## i18n
- Namespace `messaging.*` for any UI; **message bodies come from `message_templates` per locale**, not
  the UI catalog. Render each recipient's message in their resolved locale (`11`).

## Testing
- Unit: `renderTemplate` interpolation + locale formatting + correct magic-link embedding; idempotency
  key derivation; provider failure mapping (retryable vs permanent).
- Integration (provider mocked): enqueue → send once → `messages` recorded; re-enqueue same key → no
  second send; webhook flips status; signature rejection on a forged webhook.

## Implementation steps
1. `message_templates` + `messages` tables + migrations.
2. Provider interfaces + `resendEmailProvider` + `metaWhatsAppProvider` adapters (worker-only, timeouts).
3. `renderTemplate` (pure, locale-aware, magic-link embed) + template queries/mutations.
4. `enqueueSend` (deterministic jobId) + the `messaging` worker pipeline (idempotent, throttled, tracked).
5. Webhook route handlers (signature-verified, idempotent status updates).
6. Emit the `*.sent` events; wire `19`/`26` to call `enqueueSend`.
7. Tests (above).

## Definition of done
- Inherits `README.md §6`. Plus: email + WhatsApp behind interfaces with worker-only adapters;
  locale-aware templating with correct magic-link embedding; one idempotent, throttled, tracked send
  pipeline; signed webhooks updating delivery status; no double-sends; D10 noted at go-live.

## Out of scope / future
- SMS/push channels, two-way WhatsApp conversations (`33`), template A/B testing, drip sequences
  beyond reminders. Campaign scheduling/audience logic lives in `19`/`26`.
