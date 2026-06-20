# 25 — Wedding Feed & Guest Photo Upload  (project-features.md #11)

> Goal: a shared wedding gallery — guests upload photos/videos via magic link (no account), the
> couple moderates (auto-approve or manual), everyone sees an Instagram-style feed of **approved**
> media, and after the wedding all media can be downloaded as a ZIP.

## Status & dependencies
- Phase 5 (media & engagement). Depends on: `10-media-and-storage.md` (uploads, key strategy,
  worker processing, EXIF strip, thumbnails, serving, **ZIP build** — this file **sits on** that
  pipeline, never redefines it), `07` (guest magic-link sessions, CSRF), `08` (tenancy),
  `06`/`05` (events + `media` queue), `09` (export-ready notification), `04` (`uploadInit` limiter),
  `11`, `12`.
- Blocks: nothing (leaf feature).
- Decisions gating: **D11** (upload malware scan) is open but absorbed by `10`'s no-op `MalwareScanner`
  placeholder — this file inherits it, adds nothing. All other decisions locked (D4 storage = R2).

## Golden rules in focus
- **Authorize on the server, every time.** Upload/feed/moderation re-check the principal + a
  server-resolved `weddingId`; guests are scoped to **their own** wedding (`00 §1`), never a slug.
- **Heavy/external work is a job:** processing, thumbnails, EXIF strip, and ZIP all run in `10`'s
  `media` worker — never in a request.
- **Serve user media from STORAGE, not the app origin** (`10 §6`): approved media via the public
  bucket + `next/image`; pending/exports only via short-lived `authorize()`-gated signed URLs.

## User stories / acceptance scenarios
- As a **guest** (magic link, no account), I can upload **photos/videos** with an optional caption
  (`gallery.upload`), and browse the **feed** of approved media in a timeline, loading more as I scroll
  (`gallery.viewFeed`).
- As a **couple/planner**, I choose the per-wedding **moderation mode** — **auto-approve** (live once
  processed) or **manual** (held for me); in manual mode I see a **pending queue** and **approve**
  (publishes to feed) or **reject** (removes) each item (`gallery.moderate`).
- As a **couple/planner**, after the wedding I **request a ZIP** of all approved media and am notified
  with a time-limited download link when it's ready.

## Data model (Drizzle)
Owns `photos` + `gallery_exports` (columns frozen in `00 §3` — referenced, not re-listed) plus a
feature-local settings table. Reference-only: `guests` (`01`, the uploader), `weddings` (`08`).
Enums `media_type`, `moderation_status` from `00 §7` (do not redefine).

- **`photos`** (`00 §3`): `uploaded_by_guest_id?` is FK `guests` `onDelete: set null`; `status`
  (`moderation_status`) defaults `pending`. Responsive derivative keys (`sm/md/lg`) from `10` stored
  alongside `thumbnail_key` (jsonb `variants` or key convention — pick one, document). Add index
  **`(wedding_id, status, created_at desc)`** for the feed + pending-queue keyset scans.
- **`gallery_exports`** (`00 §3`): `status` `requested`/`building`/`ready`/`failed`; `expires_at` set
  when `10` reports the ZIP ready.
- **`gallery_settings`** (NEW — flag for `00 §3`): `wedding_id` (PK), `moderation_mode` (new enum
  `gallery_moderation_mode` = `auto` | `manual`, default `manual`), `created_at`/`updated_at`. One
  row per wedding, created lazily (default `manual`) on first read/write.
- Migration notes: add `gallery_moderation_mode` to `00 §7` and `gallery_settings` to `00 §3`. The
  worker write-back (`10 §5`) sets `thumbnail_key`/dims/`duration`/`status` via this feature's mutation.

## Validation (Zod)
Types via `z.infer`; all ids re-checked server-side against the caller's scope. The file bytes/MIME/
size are validated by `10` (`/sign` + `/complete` + worker sniff) — this feature validates only the
row-level inputs:
- `completeGalleryUploadSchema` — `{ weddingId, uploadedByGuestId?, storageKey, type, contentType, size, caption? }` (caption `max 500`).
- `moderationDecisionSchema` — `{ weddingId, photoId, decision: z.enum(['approve','reject']) }`.
- `setModerationModeSchema` — `{ weddingId, mode: z.enum(['auto','manual']) }`.
- `feedQuerySchema` — `{ weddingId, cursor?, limit: z.number().int().max(48).default(24) }`; `requestExportSchema` — `{ weddingId }`.

## Server layer (`features/gallery/server/`)
- `queries.ts`:
  - `listFeed({ weddingId, cursor, limit })` — keyset page of **`status='approved'`** rows ordered
    `created_at desc`, mapped to feed DTOs (public URLs + responsive keys via `10` `publicUrl`); no N+1.
  - `listPending({ weddingId, cursor })` — `status='pending'` rows for the moderation queue (signed
    URLs via `10`, since pending media is private).
  - `getModerationMode(weddingId)`, `getExport({ weddingId, exportId })`.
- `mutations.ts` (pure data ops, no auth/events — callers do those):
  - `createPhoto(input)` — insert a `photos` row (`status='pending'`); used by `10`'s `/complete`.
  - `attachProcessedMedia(input)` — the `10 §5` write-back: set `thumbnail_key`/variants/`width`/
    `height`/`duration`, and the **post-process status** (`approved` if mode=auto, else stays
    `pending`). Idempotent (no-op if already set).
  - `setPhotoModeration({ weddingId, photoId, decision, approvedBy })` — set `approved`/`rejected`,
    `approved_by`/`approved_at`; on approve trigger the private→public move (via `10`); on reject
    delete the object (via `10`). Returns the row for the event.
  - `setModerationMode(weddingId, mode)` — upsert `gallery_settings`.
  - `createExport({ weddingId, requestedBy })` — insert `gallery_exports` (`status='requested'`).
- `actions.ts` (pipeline `00 §1.1`): each authorizes the named capability before mutating —
  - `completeGalleryUploadAction` (called by `10`'s `/complete`) — `authorizeGuest` **`gallery.upload`**
    → `createPhoto` → emit **`photo.uploaded`** (→ `10` processes). Bytes/limits/ticket are `10`'s.
  - `moderatePhotoAction` — `authorizeMember` **`gallery.moderate`** → `setPhotoModeration` → emit
    **`photo.approved`**/**`photo.rejected`** → revalidate feed cache.
  - `setModerationModeAction` — `authorizeMember` **`gallery.moderate`** → `setModerationMode`.
  - `requestGalleryExportAction` — `authorizeMember` **`gallery.moderate`** → `createExport` → emit
    **`gallery.export_requested`** (→ `10` builds the ZIP).

## Events (`features/gallery/events/`)
- **Emit** (all in `00 §4`): `photo.uploaded` (on row create), `photo.approved` / `photo.rejected`
  (on moderation), `gallery.export_requested` (on export request).
- **Consume** (idempotent handlers):
  - `photo.uploaded` — handled by `10`'s `media` pipeline (process → write back via `attachProcessedMedia`).
    When mode=**auto**, the write-back sets `approved`; this feature emits **`photo.approved`** so the
    feed cache invalidates (the only feed-state change without a human click).
  - `photo.approved` / `photo.rejected` — invalidate `cache:gallery-feed:<weddingId>`.
  - `gallery.export_ready` (emitted by `10`'s worker) — handled here/via `09`: notify `requested_by`
    (email/WhatsApp) with the signed, expiring download link.

## Background jobs
- **Owns no media jobs** — processing + ZIP are `10`'s `media`-queue jobs (idempotent via
  `jobId`-from-key / `gallery-export:<exportId>`); export-expiry sweep is `10`'s `maintenance` job.
  This file only sets `expires_at` semantics (e.g. 7 days) when `10` reports the ZIP ready.

## Caching
- `ourhappymoment:cache:gallery-feed:<weddingId>` (NEW — flag for `00 §5`; parallel `cacheTag.galleryFeed`),
  TTL **hours** (approved media is near-immutable). Holds the first feed page; deeper pages keyset
  straight from Postgres. **Invalidate** on every approved-media state change: `photo.approved`,
  `photo.rejected`, and any delete/caption edit of an approved item. Cold cache must be correct, just
  slower. Pending-queue + settings reads are authority data (not cached).

## Routes & UI
- **Guest feed + upload:** `/(public)/[weddingSlug]/gallery` (`00 §6`) — **server component** renders
  the approved feed (paginated grid/timeline, `next/image`, responsive `srcset` from `10`'s
  derivatives, lazy-load below the fold). A small **`'use client'`** leaf handles upload (file pick →
  `10`'s `/sign` → direct R2 PUT → `/complete` → `completeGalleryUploadAction`) and "load more". Guest
  session required (`gallery.viewFeed` / `gallery.upload`); reached via `/i/[token]` (`07`).
- **Couple moderation:** `/(app)/weddings/[weddingId]/gallery` — server component: moderation-mode
  toggle, the **pending queue** (approve/reject per item, client leaf), the approved grid, and the
  **"Download all as ZIP"** action with export status (requested/building/ready → signed link).
- States: empty (no photos yet — CTA to share the link / upload), loading (Suspense skeleton grid),
  upload-in-progress (per-file progress, then "awaiting approval" / "posted"), error (typed, no
  internal detail), export building (poll status) → ready (download).

## i18n
- Namespace `gallery.*`: upload prompts, caption placeholder, moderation labels (pending/approved/
  rejected, auto/manual), feed empty state, export status + "download". No hard-coded user-facing
  strings; ro + en; dates (upload time) localized at render.

## Security & authorization
- Capabilities (`00 §2`): `gallery.viewFeed` + `gallery.upload` are guest-scoped (`S`) and member
  (`O`); `gallery.moderate` (mode toggle, approve/reject, export request) is **member-only** — guests
  are denied. **Assume every id in the URL is attacker-controlled:** `weddingSlug`/`weddingId`/`photoId`/
  `exportId` re-resolved server-side; a guest session can only ever feed/upload to **its own** wedding
  (`01 §1`), never reach moderation or another wedding's media.
- **Uploads** rate-limited via `10`'s `uploadInit` preset; type/size validated server-side by `10`
  (declared at `/sign`, authoritative sniff + EXIF/GPS strip + size re-check in the worker). CSRF on
  every mutation. **Pending/rejected media + exports never serve from the app origin** — short-TTL,
  `authorize()`-gated signed URLs only (`10 §6`); approved media from the public bucket. No SQL/stack/
  storage/SDK detail leaks to guests (`13`).

## Accessibility
- Feed is a semantic list; each media item has meaningful alt text (caption or a localized fallback);
  controls are real `<button>`s, keyboard-reachable, with visible focus. Upload `<input type="file">`
  has a real `<label>`; progress + outcome announced via `aria-live`. Moderation approve/reject have
  accessible names and announce the result; status uses **text + icon, not color alone**. Honor
  `prefers-reduced-motion` (no autoplay/parallax on the feed; pause video by default). `lang` per locale.

## Performance
- Keyset pagination over `(wedding_id, status, created_at desc)`; never offset-scan. `next/image` +
  responsive sizes + lazy-load below the fold; long `Cache-Control` on immutable approved keys; feed
  first page Redis-cached. Upload posts bytes **direct to R2** (web bundle stays lean — storage SDK is
  worker-only, `10 §1`). No fetch waterfalls; stream the shell, fill the grid via Suspense.

## Testing
- Unit: keyset cursor encode/decode; the auto-vs-manual branch in `attachProcessedMedia`
  (auto ⇒ `approved`, manual ⇒ stays `pending`); feed/pending DTO mapping.
- Integration (queue in-process, `media` pipeline mocked at the write-back seam): guest upload → row
  `pending` → `photo.uploaded` → write-back; **auto** publishes + emits `photo.approved` + invalidates
  feed cache; **manual** holds, then `moderatePhotoAction` flips state, emits, invalidates; export
  request → `gallery.export_requested` → ready → notify.
- Authorization + idempotency: a guest **cannot** moderate, set mode, request export, or touch another
  wedding's gallery (forged id); write-back + moderation idempotent on retry; the feed never returns
  non-`approved` rows.

## Implementation steps
1. `photos` + `gallery_exports` (`00 §3`) + `gallery_settings` + `gallery_moderation_mode` enum; add
   both new names to `00`; migration.
2. Zod schemas (complete-upload, moderation decision, mode, feed query, export request).
3. Queries (`listFeed`, `listPending`, `getModerationMode`, `getExport`) + mutations (`createPhoto`,
   `attachProcessedMedia` auto/manual branch, `setPhotoModeration`, `setModerationMode`, `createExport`).
4. Actions + events (`completeGalleryUploadAction`, `moderatePhotoAction`, `setModerationModeAction`,
   `requestGalleryExportAction`) + feed-cache invalidation handlers + `gallery.export_ready` notify.
5. Wire the `10 §5` write-back seam (`attachProcessedMedia`) + the auto-mode `photo.approved` emission.
6. Guest UI: feed (server, `next/image`, paginated, lazy) + upload leaf (`'use client'`, `10`'s flow).
7. Couple UI: mode toggle + pending queue + approved grid + ZIP export with status. Then tests (above).

## Definition of done
- Inherits `README.md §6`. Plus: guests upload photos **and** videos via magic link with no account
  (`gallery.upload`); per-wedding **auto/manual** moderation works (pending queue + approve/reject,
  `gallery.moderate`) emitting `photo.approved`/`photo.rejected`; the feed shows only **approved**
  media, paginated, via `next/image` from the public bucket, first page cached + invalidated on
  approve/reject; couple can ZIP all approved media and is notified when ready with an **expiring**
  signed download; uploads rate-limited + validated server-side by `10`; cross-tenant + non-member
  access proven impossible.

## Out of scope / future
- Face/NSFW auto-moderation, reactions/comments on feed items, per-guest upload albums, resumable
  large-video uploads, on-the-fly resizing, document-style previews → `33-future-backlog.md`. Upload
  bytes/limits/processing/serving/ZIP-build internals live in `10-media-and-storage.md` (referenced,
  not redefined here).
