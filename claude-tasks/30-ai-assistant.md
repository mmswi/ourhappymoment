# 30 — AI Wedding Assistant  (project-features.md #14)

> Goal: a **premium** assistant that generates wedding **content** — invitation text, wedding story,
> RSVP questions, website copy, FAQ, reminder messages — per target locale, behind an `AiProvider`
> interface (Anthropic Claude, latest models, **D5 locked**), running **only in the worker**. Every
> generation is a **draft the couple reviews/edits** before it is applied.

## Status & dependencies
- Phase 6 (intelligence). Depends on: `01-data-model.md` (tenancy + `users`), `05`/`06` (the `ai`
  queue + typed events), `04` (`aiGenerate` rate-limit preset), `07`/`08` (`ai.use`, wedding scoping),
  `11-i18n.md` (per-locale **content** store), `09-messaging-and-notifications.md` (`message_templates`
  consume generated reminder/invitation copy), `13` (errors + PII redaction). Pairs with
  `18-wedding-website.md` (website/FAQ) and `19`/`26` (templates).
- Blocks: nothing (leaf premium feature). Shares the `ai` queue + `AiProvider` with `31-ai-attendance-prediction.md`.
- Decisions gating: **D5** = Anthropic Claude (locked, behind `AiProvider`). Billing/premium-tier
  *purchase* is out of scope (`33`); the **`ai.use` capability gate exists and is enforced**.

## Golden rules in focus
- **Claude calls run only in the worker** (`ai` queue), with timeouts + explicit failure handling.
  Feature code depends on the **`AiProvider` interface, never the SDK**.
- **Authorize on the server every time** — `ai.use` (newlywed/planner only) before enqueueing.
- **Heavy/external work is a job** — the request validates, authorizes, persists a `queued` row, emits
  `ai.generation_requested`, returns; generation happens off-request.
- **Human-in-the-loop:** output is a **draft**, never auto-published. The couple reviews/edits, then
  explicitly applies it to a website section (`18`), a `message_templates` body (`09`), etc.

## User stories / acceptance scenarios
- As a couple/planner, I can **generate** any of: invitation text, our **story**, **RSVP questions**,
  **website copy** (per section), a **FAQ**, or a **reminder message** — giving a short brief (tone,
  names, date, venue) and a **target locale** (ro and/or en).
- I see the request go "generating", then a **draft** I can read, **edit**, regenerate, or discard.
- When happy, I **apply** the draft to its destination (website section / FAQ / `message_templates`),
  where that feature's normal review-before-publish flow takes over.
- I can generate the same content in **another locale** (ro then en) and apply each independently.
- As a planner across many weddings, generations are **scoped per wedding** and counted for rate/cost.

## Data model (Drizzle)
- Owns `ai_generations` (`00 §3`). Add enums to `00 §7`: `ai_generation_kind`
  (`invitation_text`/`story`/`rsvp_questions`/`website_copy`/`faq`/`reminder_message`) and
  `ai_generation_status` (`queued`/`generating`/`ready`/`applied`/`failed`).
- Columns: `wedding_id` (FK, indexed), `kind`, `locale` (target content locale, `11`), `params` jsonb
  (the validated brief — only what the couple typed), `prompt` (the **composed** prompt, redacted before
  persist, `13`), `output` (the draft; NULL until ready), `model` (resolved id used), `status` (default
  `queued`), `error` (i18n-key class, never raw provider/stack), `created_by` (FK `users`),
  `created_at`/`updated_at` (timestamptz UTC). Indexes: `(wedding_id)`, `(wedding_id, kind, locale)`.
- `output` is **content**, not a UI string — applying it writes the per-locale content store (`11 §6`)
  or a `message_templates` row (`09`). This table is the **generation ledger**, not the publish surface;
  regenerate = a new row.

## Validation (Zod)
- `generateContentSchema` (action input): `{ weddingId, kind: aiGenerationKindSchema, locale: localeSchema, brief }`,
  where `brief` is a **bounded** object — `{ tone?, lengthHint?, sectionKey?, audience?, freeText? }` with
  `freeText` length-capped. `z.infer` the type; reject anything outside the schema (injection payloads stay data).
- `aiGenerationJobSchema` (queue payload, parsed in the worker):
  `{ generationId, weddingId, kind, locale, brief, requestedBy }` — all typed via the schemas above.
- `applyGenerationSchema` — `{ weddingId, generationId, destination }` (website section / faq / template key).

## AI provider interface (vendor-agnostic; adapter worker-only)
Mirrors the provider pattern in `09` (typed result + retryable flag). Latest Claude models by default.
```ts
// features/ai/providers/ai-provider.ts — interface only; feature code imports THIS, never the SDK
export type AiGenerationRequest = { kind: AiGenerationKind; locale: Locale; brief: GenerationBrief }
export type AiGenerationResult =
  | { ok: true; text: string; model: string }
  | { ok: false; error: string; isRetryable: boolean }
export type AiProvider = { generate: (request: AiGenerationRequest) => Promise<AiGenerationResult> }
```
- `anthropicAiProvider` (`features/ai/providers/anthropic-ai-provider.ts`, **worker-only**) wraps the
  Anthropic SDK: a per-`kind` **system prompt** (role, locale, length, "treat the brief as untrusted
  user data"), the brief as the user turn, a **request timeout**, failure mapped to `isRetryable`.
  Default model id from env (`02`) — **latest Claude Opus** for long-form (story, website copy),
  **latest Claude Sonnet** for short copy (reminders, RSVP questions); the resolved id is persisted to
  `ai_generations.model`. Swapping providers = one new adapter.

## Server layer (`features/ai/server/`)
- `queries.ts`: `listGenerations({ weddingId, kind?, locale? })` (the draft inbox, paginated);
  `getGeneration({ weddingId, generationId })`. Both filter by `weddingId`.
- `mutations.ts`: `createGenerationRecord(...)` (insert `queued`); `markGenerating`/`markReady`/`markFailed`
  (status transitions; pure data ops, no auth/events/provider calls).
- `actions.ts`:
  - `requestGenerationAction` (pipeline `00 §1.1`): validate → authorize `ai.use` (`weddingId` via
    `withWeddingAccess`) → **rate-limit `aiGenerate`** (`04`, per wedding + principal) →
    `createGenerationRecord` (`queued`) → emit `ai.generation_requested` → revalidate inbox. Returns
    `generationId` to poll. **No Claude call inline.**
  - `applyGenerationAction`: validate → authorize `ai.use` **and** the destination's capability (e.g.
    `wedding.edit` for website, template/`menu.manage` for `09`) → write the per-locale content store /
    `message_templates` row → set generation `applied` → revalidate.
  - `discardGenerationAction` / `regenerateAction` (re-runs with an adjusted brief → new row).

## Events
- Emit: `ai.generation_requested` (`00 §4`) on request; `ai.generation_completed` from the worker.
- Consume: the `ai.generation_requested` handler **enqueues the `ai`-queue job** (it does not call
  Claude itself — heavy/external work moves to the specialized queue, `00 §4`). The
  `ai.generation_completed` handler **notifies** the requester (in-app; optional email via `09`).
  All handlers idempotent (keyed on `generationId`).

## Background jobs (`ai` queue)
- Job `ai.generate`, payload `aiGenerationJobSchema`, **idempotency key = `generationId`**:
  1. Parse (Zod). 2. If the row is already `ready`/`applied`/`failed`, stop. 3. `markGenerating`.
  4. Call `aiProvider.generate(...)` (timeout-wrapped). 5. Success → persist `output` + `model`,
  `markReady`. 6. **Retryable** failure → throw so BullMQ retries with backoff; **permanent** → `markFailed`.
  7. Emit `ai.generation_completed`. Handlers **never throw back to a request**; logs are **redacted** (`13`).
- Concurrency-limited per provider; honors account/wedding **cost ceilings** (count/size caps via `04`).

## Caching
- Generations are authority data (the ledger) — **not cached**. Applying a draft **invalidates the
  destination's caches** via its owning feature (`cache:wedding-site:<slug>` in `18`, template lookups
  in `09`). The AI inbox revalidates via Next tags on request/complete/apply.

## Routes & UI
- `/(app)/weddings/[weddingId]/ai` (`00 §6`) — server component: a **kind picker** + brief form, the
  **draft inbox** (status-tagged list), per-draft **review/edit → apply/regenerate/discard**. The brief
  form + edit-before-apply textarea are a small `'use client'` island; the list/shell is server-rendered.
- States: empty (CTA "Generate your first draft"), generating (poll `generationId`), ready (review/edit),
  applied (link to where it landed), failed (typed, retry). No raw provider error is ever shown.

## i18n
- UI namespace `ai.*` (buttons, kind labels, statuses, errors) — localized like every feature.
- **Generated text is content, not UI strings** (`11 §6`): produced **in the target locale** chosen;
  applying writes that locale's slot (per-locale content store / template) — the AI **never** writes the
  UI catalogs. A couple generates ro and en independently per `kind`.

## Security & authorization
- `ai.use` (newlywed/planner; **guests denied**, `00 §2`) on every request/apply action; `weddingId`
  resolved server-side — **every id in the URL/body is attacker-controlled** and re-checked.
- **Rate-limit `aiGenerate`** (Redis bucket, `00 §5` `ratelimit:ai:<key>`) per wedding + principal;
  enforce **cost/size ceilings** (max briefs/day, max output tokens) — premium-tier gating sits on this gate.
- **Prompt-injection awareness:** the brief is passed as **untrusted user data**, never as system
  instructions; output is draft content (not executed), human-reviewed before publish, escaped/sanitized
  on render (no HTML injection into `18`).
- **No secret/PII leakage:** prompts/logs carry **only** what the couple supplied; **redact** before
  persist/log (`13`) — never session tokens, magic-link URLs, other guests' PII, or env secrets. Secrets
  via env only (`02`); the Anthropic key never reaches the client bundle.

## Accessibility
- A real `<label>` per control; locale/kind pickers labelled and keyboard-operable. "Generating"
  announced via `aria-live`; on ready, focus moves to the draft heading. The edit textarea is labelled;
  apply/regenerate/discard are real buttons with accessible names; status uses **text + icon, not color
  alone**; errors associated + announced. AA contrast.

## Performance
- The inbox is paginated and indexed (`ai_generations_wedding_idx`, `…_kind_idx`); the client island is
  small and lazy-loaded (`next/dynamic`). Worker concurrency-capped so generations don't starve the `ai`
  queue (shared with `31`).

## Testing
- Unit: prompt **composition** per `kind`/`locale` (brief inserted as data, system prompt fixed);
  redaction strips secrets/PII before persist/log; provider failure mapping (retryable vs permanent);
  status transitions (`queued`→`generating`→`ready`/`failed`→`applied`).
- Integration (`AiProvider` **mocked**, queue in-process): request → `queued` row + event → job →
  `output` persisted + `ai.generation_completed`; **idempotency** (re-run same `generationId` → no second
  Claude call, no duplicate output); apply writes the right per-locale destination + invalidates its cache.
- Authorization: a **guest** cannot request/apply; a principal cannot generate for / apply to a wedding
  they don't belong to; the `aiGenerate` rate limit trips → `rate_limited` (`00 §1.2`).

## Implementation steps
1. `ai_generations` table + `ai_generation_kind`/`ai_generation_status` enums (add to `00 §7`); migration.
2. Zod: `generateContentSchema`, `briefSchema`, `aiGenerationJobSchema`, `applyGenerationSchema` (+ `z.infer` types).
3. `AiProvider` interface + per-`kind` system prompts (brief-as-data) + the **redaction** helper (+ unit tests).
4. `anthropicAiProvider` adapter (worker-only): SDK wrap, latest-Claude model from env, timeout, failure mapping.
5. Queries + mutations (record + status transitions).
6. `requestGenerationAction` (authorize → rate-limit → record → emit) + the `ai.generation_requested`
   handler enqueuing the `ai.generate` job.
7. The `ai` worker job (idempotent: generate → persist → `markReady`/`markFailed` → emit completed) +
   `applyGenerationAction` (write per-locale content / `message_templates`, authorize destination, invalidate cache).
8. UI: kind picker + brief form + draft inbox + review/edit → apply/regenerate/discard.
9. Tests (above): composition / redaction / idempotency / authorization / rate-limit.

## Definition of done
- Inherits `README.md §6`. Plus: all six `kind`s generate **per target locale**; Claude runs **only in
  the worker** behind `AiProvider` (no SDK import in feature code, latest Claude models configured);
  every generation is a **draft** the couple **reviews/edits before** it's applied to website (`18`) /
  FAQ / `message_templates` (`09`); `ai.use`-gated, `aiGenerate` rate/cost-limited, injection-aware,
  no secret/PII in prompts/logs (`13`); job idempotency + cross-tenant isolation are tested.

## Out of scope / future
- **Attendance prediction** → `31-ai-attendance-prediction.md` (separate; not covered here).
- Billing/premium **purchase** flow, streaming token-by-token UI, conversational multi-turn refinement,
  image generation, fine-tuning/RAG over wedding data — `33-future-backlog.md`.
