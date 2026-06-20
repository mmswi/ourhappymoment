# 31 — AI Attendance Prediction  (project-features.md #15)

> Goal: estimate **expected attendance, no-show probability, meal estimates, and accommodation
> needs** before all RSVPs are in — a premium, worker-computed estimate kept strictly separate from
> *actual* counts.

## Status & dependencies
- Phase 6 (premium). Depends on: `16-rsvp` (the shared tally `01 §5` for actuals/inputs), `30-ai-assistant`
  (reuse the `AiProvider` interface + Claude adapter), `15-guests`, `05`/`06` (jobs/events), `04`
  (cache, rate limit), `08`, `11`, `12`.
- Decisions gating: **D5** (AI = Claude, locked, behind interface). Premium-tier gate exists (billing
  out of scope).

## Golden rules in focus
- **Predicted ≠ actual.** Never store predictions in, or read them from, the actual-count path
  (`01 §5`). Separate table, separate cache keys, clearly labeled in the UI.
- External AI runs **only in the worker**, wrapped with timeouts + failure handling; idempotent jobs.
- `weddingId`-scoped; `ai.use`.

## User stories / acceptance scenarios
- As a couple/planner (premium), I see, before RSVPs close: **expected final attendance** (a range,
  not false precision), **no-show probability** for confirmed guests, **meal estimates** per menu, and
  an **accommodation-need estimate** — each with a confidence indicator and "as of" timestamp.
- The estimate **refreshes** as RSVPs arrive, and I understand it is a prediction, distinct from the
  confirmed numbers I see on the RSVP dashboard (`16`).

## Data model (Drizzle)
- Owns `attendance_predictions` (`00` registry): `wedding_id`, `computed_at`, `expected_attendance`
  (store as a range: `expected_min`/`expected_max` + point estimate), `no_show_probability`,
  `meal_estimates` (jsonb: per `menu_id`), `accommodation_estimate`, `confidence`, `model`,
  `inputs_hash`, `inputs` (jsonb snapshot of the features used). Index on (`wedding_id`,`computed_at`).
- Reads (never writes) the tally (`01 §5`), guests/groups, menus, reminder/response history.

## Validation (Zod)
- `predictionInputsSchema` (the feature vector), `predictionOutputSchema` (ranges, probability 0–1,
  meal estimate map, accommodation estimate, confidence). The AI/model output is **parsed + validated**
  before persisting (never trust raw model output).

## Server layer (`features/ai-prediction/server/`)
- `queries.ts`: `getLatestPrediction(weddingId)` (cached `cache:analytics:<weddingId>:prediction` —
  note: a prediction key, clearly namespaced and distinct from actual-count keys).
- `domain/features.ts` (pure, unit-tested): build the input vector from facts — invited vs
  confirmed/declined/pending (`01 §5`), **response velocity** (responses over time), **days to event**,
  group sizes, child ratio, historical no-show rate (if available; else a documented prior). Pure and
  testable so the model layer is swappable.
- `actions.ts`: `requestPredictionAction` (authorize `ai.use`, rate-limited `aiGenerate`) → emit
  `ai.generation_requested` (kind = prediction) — the heavy work is a job.

## Events
- Emit: `ai.generation_requested` (prediction kind). Consume: `rsvp.submitted`/`rsvp.updated` →
  enqueue a **debounced** prediction refresh (coalesce bursts via a deterministic jobId).
- On completion the worker writes `attendance_predictions` + cache; (optional) emit a completion
  signal for the UI.

## Background job (`ai` queue)
- Build inputs (`domain/features`) → produce the estimate. Two modes behind the `AiProvider` interface
  (`30`): (a) an **AI reasoning** call (Claude) over the structured inputs returning a validated JSON
  estimate; and/or (b) a **transparent statistical baseline** (e.g. apply a no-show prior to pending
  vs confirmed) so there is always a sane, explainable fallback if the AI call fails. Validate output
  (`predictionOutputSchema`), persist a snapshot (`inputs_hash` dedupes identical recomputations),
  cache it. Idempotent + debounced.

## Caching
- `cache:analytics:<weddingId>:prediction` (TTL minutes) — **separate** from actual-count keys.
  Invalidated/refreshed by the debounced job on RSVP changes.

## Routes & UI
- Surfaced on the analytics dashboard (`29`) and/or `/(app)/weddings/[weddingId]/ai` as a clearly
  **labeled "Prediction (estimate)"** panel: ranges + confidence + "as of" + a one-line "how this is
  estimated". Never shown as a confirmed count.
- States: not-yet-computed (CTA/auto), computing, ready (with confidence), low-confidence (early, few
  responses → wide range + caveat), AI-unavailable (falls back to the statistical baseline, labeled).

## i18n
- Namespace `prediction.*`. Ranges/percentages localized; "estimate"/"confidence"/"as of" phrased
  translation-safely; never color-only for confidence.

## Security & authorization
- `ai.use`; `weddingId` server-resolved; rate-limited. No PII in prompts/logs beyond what's needed;
  redact (`13`). Inputs are this wedding's data only — no cross-tenant leakage. Premium gate checked.

## Accessibility
- Confidence/ranges conveyed with text (not color/graph alone); panel readable in order; AA contrast.

## Performance
- Cached; refreshes debounced (a burst of RSVPs → one recompute). The statistical baseline is cheap;
  the AI call is the only heavy step and is a job.

## Testing
- Unit (priority): `domain/features` vector construction; the statistical baseline math (prior
  application, range derivation) on fixtures; output validation rejects malformed model output.
- Integration: RSVP change → debounced refresh → prediction updates; AI failure → labeled statistical
  fallback; **a test asserting predictions never overwrite or read from the actual-count path**;
  cross-tenant isolation.

## Implementation steps
1. `attendance_predictions` table + migration (ranges, not single points).
2. `domain/features` (pure) + the statistical baseline (pure) — unit-test both FIRST.
3. `predictionInputs`/`predictionOutput` Zod schemas (+ output validation).
4. `requestPredictionAction` + the `rsvp.*` debounced-refresh handler.
5. The `ai` job: inputs → AiProvider (`30`) and/or baseline → validate → persist → cache. Idempotent.
6. Labeled prediction UI panel (ranges + confidence + "as of") on `29`/`/ai`.
7. Tests (above), incl. the predicted-vs-actual separation test.

## Definition of done
- Inherits `README.md §6`. Plus: predictions render as labeled estimates with ranges + confidence,
  refresh debounced on RSVP changes, **never** mix with actual counts (proven by test), fall back to an
  explainable statistical baseline if the AI call fails, and never leak across tenants.

## Out of scope / future
- Cross-wedding learning / portfolio models (`32`), per-guest no-show scoring beyond aggregate, weather/
  seasonality signals, calibration dashboards. Real model training pipelines.
