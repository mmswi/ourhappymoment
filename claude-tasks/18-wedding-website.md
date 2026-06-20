# 18 — Wedding Website / Digital Invitation  (project-features.md #2)

> Goal: the public, guest-facing wedding site (`app.ro/<slug>` or `<slug>.app.ro`) — a customizable,
> reorderable, per-locale set of sections plus large Accept/Decline actions — and the in-app editor.
> It is **near-static and cacheable**; first load must be fast for Romanian guests on phones (M2).

## Status & dependencies
- Phase 3. Depends on: `01-data-model.md` (`weddings`: slug/status/visibility/event_date),
  `08` (tenancy + slug routing), `16-rsvp` (Accept/Decline link target), `10-media` (hero image/video),
  `11-i18n` (locale routing, hreflang), `12` (tokens), `04` (cache + tags), `06` (events).
- **Forward integrations (not hard deps — never depend on a higher number):** schedule (`23`),
  accommodation (`22`), gift preferences (`27`). 18 defines each section's **type** now; the section
  renders only when its source feature has publishable data, otherwise it is hidden.
- Blocks: `19-invitations` (links resolve to this site), `26-save-the-date` (reuses the public shell).
- Decisions gating: none — all locked (Tailwind, R2 for media, server+actions per `README §3`).

## Golden rules in focus
- **Authorize on the server; the slug is attacker-controlled (`00 §6`).** Public visibility is computed
  server-side from `status` + `visibility`, never from the URL.
- **Server Components by default**; push `'use client'` only into the editor's interactive widgets.
- **Cache deliberately:** read-through `cache:wedding-site:<slug>` + Next cache; invalidate on edit/publish.
- **Validate every boundary with Zod** — section content is a discriminated union on section type.

## User stories / acceptance scenarios
- As a **couple/planner**, I can edit my site: choose a template/theme, add/remove/**reorder** sections
  (hero, couple story, countdown, event details, schedule, dress code, gift preferences, accommodation,
  FAQ, contact), toggle each section's visibility, and author **per-locale** content (ro/en).
- I can set a hero **image or video** (`next/image` / poster), preview the draft, then **publish**
  (`draft → published`); publishing warms the public cache.
- As a **guest**, I open `app.ro/<slug>` (or the subdomain) and see a fast, mobile-first invitation with
  the couple's sections in their locale, and two large **Accept / Decline** buttons.
- Accept/Decline take me to the RSVP flow (`16`); after responding I see a **confirmation message**.
- An unpublished (draft) or wrong slug shows a 404 publicly; an **unlisted** published site renders but is
  `noindex` and absent from the sitemap.

## Data model (Drizzle)
Owned by this feature (NEW canonical names — see summary; reference shared `weddings` from `01`, never redefine it):
- `wedding_pages` (1:1 with a wedding): `wedding_id` (unique FK), `template` (enum `page_template`),
  `theme_tokens` (jsonb — palette/type overrides on the `12` tokens), `seo` (jsonb: per-locale
  `{ title, description }`), `og_image_key` (text? → `10`), `published_at` (timestamptz?), `created_at`,
  `updated_at`. Index on `wedding_id`.
- `wedding_page_sections` (the reorderable rows): `id`, `wedding_id`, `wedding_page_id` (FK, cascade),
  `type` (enum `page_section_type`), `sort_order` (integer), `is_visible` (boolean, default true),
  `content` (jsonb — **per-locale**, `{ ro: {...}, en: {...} }`, shape depends on `type`),
  `media_key` (text? → `10`), `created_at`, `updated_at`. Indexes: `(wedding_id)`,
  unique `(wedding_page_id, type)` (one section per type), `(wedding_page_id, sort_order)`.
- Enums (`00 §7` style, add to the registry): `page_template` (`classic`/`modern`/`minimal`/`floral`),
  `page_section_type` (`hero`/`story`/`countdown`/`event_details`/`schedule`/`dress_code`/`gifts`/
  `accommodation`/`faq`/`contact`).
- **No new visibility value.** "Private" = `weddings.status = 'draft'`; `weddings.visibility` stays
  `public | unlisted` (`01`). Publishing flips `weddings.status` (08-owned column) — referenced, not redefined.
- Migration note: seed a default `wedding_pages` + a starter set of `wedding_page_sections` on
  `wedding.created` (handler in `08`/`14`).

## Validation (Zod)
- `sectionContentSchema` — a **discriminated union on `type`** (each section's localized fields:
  hero `{ headline, subheadline?, ctaLabel? }`, story `{ body }`, dress_code `{ text }`, faq
  `{ items: [{ q, a }] }`, contact `{ items: [{ label, value, kind }] }`, etc.). `z.infer` the TS types
  so content and validation can't drift; invalid section states are unrepresentable.
- `localizedContentSchema = z.object({ ro: sectionContentSchema, en: sectionContentSchema })` (per-locale).
- `updateSectionSchema`, `reorderSectionsSchema` (`{ orderedIds: uuid[] }`), `updatePageSettingsSchema`
  (template, theme tokens, seo, ogImageKey), `publishSiteSchema` (`{ weddingId }`).

## Server layer (`features/website/server/`)
- `queries.ts`:
  - `getPublicSite(slug)` — **read-through** `cache:wedding-site:<slug>`; resolves the wedding, applies
    `resolvePublicAccess` (below), returns only **visible** sections in `sort_order` with the requested
    locale's content + schedule/accommodation/gifts pulled from their own caches. No DB on cache hit.
  - `getEditorSite({ weddingId })` — full draft (all sections, both locales, hidden ones) for the editor.
- `mutations.ts` (pure data ops): `upsertSection`, `reorderSections` (single txn, rewrites `sort_order`),
  `updatePageSettings`, `publishSite` (sets `weddings.status='published'`, `wedding_pages.published_at`).
- `actions.ts` (pipeline `00 §1.1`):
  - `saveSectionAction` / `reorderSectionsAction` / `savePageSettingsAction` — authorize `wedding.edit`
    → mutate → `revalidateTag(cacheTag.weddingSite(slug))` (no event; draft edits don't emit).
  - `publishSiteAction` — authorize `wedding.publish` → `publishSite` → emit `wedding.published` →
    revalidate the site tag.
- `domain/access.ts`: `resolvePublicAccess({ status, visibility })` — **pure, named-const** function
  returning `{ canRender, isIndexable }`; unit-tested.

## Events
- Emit: **`wedding.published`** only (`00 §4`) — handler warms `cache:wedding-site:<slug>` and notifies
  members. Draft edits/unpublish use `revalidateTag`; do **not** invent a `wedding.updated` event.
- Consume: none owned here; the `wedding.published` handler lives in this feature's `events/`.

## Background jobs
- Thin. The `wedding.published` handler (on the `events` queue) **warms the public-site cache** so the
  first guest hit is fast. Idempotent (re-warming is safe). No other jobs — media processing is `10`'s.

## Caching
- `cache:wedding-site:<slug>` (TTL hours) holds **18's composed config** (page settings + visible
  sections + locale content). Invalidated on every section/settings save and on publish; warmed on
  `wedding.published`. Matching Next tag `cacheTag.weddingSite(slug)`.
- Included schedule/accommodation/gifts render from **their own** caches (`cache:timeline:<weddingId>`,
  accommodation/registry caches) — so 22/23/27 writes need not touch the site cache. TTL-hours staleness
  on near-static info is acceptable; a publish re-warm picks up the latest.

## Routes & UI
- Public: `/(public)/[weddingSlug]` — **server component**, near-static; streams the shell with Suspense.
  Sections render server-side in order; `next/image` for hero/media; Accept/Decline are real `<a>`/buttons
  linking to `/(public)/[weddingSlug]/rsvp` (`16`) — RSVP form is **not** re-specified here.
- **Subdomain form** (`<slug>.app.ro`): Next middleware rewrites host → `[weddingSlug]`; the route still
  re-checks `status`/`visibility` server-side (never trust the host).
- Editor: `/(app)/weddings/[weddingId]/website` — server component shell; `'use client'` only for the
  section reorder/visibility controls and per-locale content forms; live preview pane. Publish button.
- States: public — loading (shell + Suspense), 404 (draft/unknown slug); editor — empty (seeded defaults),
  saving, save-error (typed), published-confirmation.

## i18n
- Two layers: **UI chrome** (editor labels, buttons, confirmation) via namespace `website.*` (`11`); and
  **authored content** stored per-locale in `wedding_page_sections.content` (the couple's own ro/en text).
- Public page sets `<html lang>` to the active locale; emits `hreflang` alternates for each published
  locale (ties to `11`). Dates/countdown localized at render (UTC `event_date` → wedding locale).

## Security & authorization
- Authorization matrix: editor reads/writes = `wedding.edit`; publish = `wedding.publish` (`00 §2`).
  Guests have **no** access to the editor. `weddingId` resolved server-side via `withWeddingAccess`.
- Public route: the slug is attacker-controlled — `resolvePublicAccess` gates rendering; **draft → 404**
  (no draft content leaks); unlisted → render but `noindex` + excluded from sitemap.
- Rate-limit the public route (`ratelimit:wedding-site:<ip>`) to blunt scraping; CSRF on all editor
  mutations; no internal errors leak to guests. Media served from R2 (`10`), not the app origin.

## Accessibility
- Semantic landmarks (`<header>`/`<main>`/`<section>` with headings); Accept/Decline are keyboard-focusable
  with visible focus and accessible names (text, not color/icon alone).
- **Hero honors `prefers-reduced-motion`:** video shows a static poster and does not autoplay; no parallax.
- Editor reorder has a **keyboard path** (move-up/move-down, not drag-only) and announces order changes
  (`aria-live`); every content field has a real `<label>`; AA contrast across all themes.

## Performance
- Public site is the budget-critical surface: RSC-first, minimal client JS, `next/image` responsive sizes,
  lazy-load below-the-fold sections, self-hosted `next/font`. Cached at Redis + Next layer; cold cache is
  correct, just slower. No fetch waterfalls — schedule/accommodation/gifts fetched in parallel from caches.
- Indexes on `wedding_id` and `(wedding_page_id, sort_order)`; the editor loads one wedding's rows only.

## Testing
- Unit: `resolvePublicAccess` (draft/published × public/unlisted → render? indexable?); section content
  discriminated-union validation; `reorderSections` produces a contiguous, stable order.
- Integration: edit + publish → public route serves cached, ordered, visible sections in the right locale;
  draft slug 404s; unlisted renders with `noindex`; `wedding.published` warms the cache; subdomain rewrite
  resolves to the same wedding and re-checks access.
- Authorization: a guest/non-member cannot load or mutate the editor; cross-tenant slug cannot expose a
  draft.

## Implementation steps
1. `wedding_pages` + `wedding_page_sections` + enums; migration; seed defaults on `wedding.created`.
2. Zod schemas (section discriminated union, localized content, reorder, settings, publish) + `z.infer` types.
3. `resolvePublicAccess` pure fn (+ unit tests) and the composing `getPublicSite` read-through query.
4. Mutations (upsert/reorder/settings/publish) + actions (edit → revalidate; publish → emit + revalidate).
5. `wedding.published` handler: warm `cache:wedding-site:<slug>`; notify members.
6. Public route (server, Suspense, `next/image`, hreflang, noindex rules) + subdomain middleware rewrite.
7. Editor route: section list (reorder + visibility, keyboard path), per-locale content forms, preview, publish.
8. Wire Accept/Decline to `16`'s RSVP route; confirmation message.
9. Tests (above).

## Definition of done
- Inherits `README.md §6`. Plus: sections are structured, reorderable, per-locale, and individually
  toggleable; hero supports image/video and honors `prefers-reduced-motion`; Accept/Decline link to `16`
  with a confirmation; draft→published publishing flips `weddings.status` and emits `wedding.published`;
  public access computed server-side (draft 404, unlisted noindex) and cannot be bypassed via slug or host;
  the public site is served read-through from `cache:wedding-site:<slug>` and invalidated on edit/publish;
  hreflang + `<html lang>` correct per published locale.

## Out of scope / future
- **Schedule/accommodation/gifts wiring** is forward-integration: render the section once `23`/`22`/`27`
  ship publishable data; until then the section type exists but stays hidden. Custom domains (BYO domain),
  password-gated sites, visual drag-canvas theming, and guestbook/live-slideshow embeds → `33-future-backlog.md`.
