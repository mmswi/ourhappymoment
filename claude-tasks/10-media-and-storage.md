# 10 — Media & Object Storage

> Goal: the **shared** object-storage layer and media-processing pipeline that the photo feed
> (`25`), vendor documents (`21`), and gallery ZIP export (`25`) all sit on. One `StorageProvider`
> interface (R2 adapter), a safe direct-to-storage upload flow, worker-side validation/processing,
> moderation + scan hooks, signed serving, and the ZIP export job. This file owns the **storage
> primitives, key strategy, pipeline, and serving strategy** — not the `photos` / `gallery_exports`
> / `vendor_documents` tables (owned by `25` / `21`).

## Status & dependencies
- Phase 1 (foundation, shared infra). Depends on: `02` (env), `04` (rate limiter `uploadInit`,
  `withLock`), `05` (the `media` + `maintenance` queues), `06` (emit/handle `photo.*`,
  `gallery.export_*`, `vendor.document_uploaded`), `07` (`authorize`, CSRF, principal).
- Blocks: `21-vendor-management` (document uploads), `25-wedding-feed-photos` (photo/video upload,
  moderation, feed, ZIP export).
- **Decision gating this file:** **D11 — antivirus/scan for uploads (ClamAV vs hosted) is OPEN.**
  Build against a `MalwareScanner` interface + a documented no-op placeholder; the scan **step
  exists in the pipeline now** so wiring a real scanner later is one adapter, not a re-architecture.
  All other decisions locked (D4: storage = Cloudflare R2 behind `StorageProvider`).

## Golden rules in focus
- **Validate every upload server-side.** Never trust client MIME — **sniff magic bytes** and enforce
  type + size limits on the server. Generate storage **keys server-side**, scoped by `weddingId`,
  unguessable, no path traversal.
- **Serve user media from STORAGE, not the app origin** (public bucket for approved gallery media via
  `next/image`; short-lived **signed URLs** for documents, gated by `authorize()`).
- **Heavy work is a job.** All processing (sniff, EXIF strip, thumbnails/transcode, ZIP) runs in the
  **worker** on the `media` queue — never in a request. Handlers are **idempotent**.
- **Everything scoped to `weddingId`** and gated by membership/role: gallery uploads are guest-scoped
  (`gallery.upload`); vendor documents are member-only (`vendor.manage`).

## The upload trust model (read this first — it drives every design choice)

`/sign` issues a **presigned target**; the client then uploads bytes **directly to R2**. The web
process **never sees the file bytes**. Therefore:

- `/sign` can only enforce a **declared-type allowlist** + a **size cap** (advisory; via presigned
  `content-length-range` where the R2 setup supports it — do **not** assume it does).
- `/complete` re-checks the object exists and its **actual** size via a storage `HEAD` (reject if
  missing or over cap), then enqueues processing. It does **not** trust the client's claimed size.
- The **authoritative magic-byte sniff + EXIF/location strip happen in the WORKER**, which
  **deletes the object and marks the row rejected** on type/size mismatch. This is still "validate
  server-side" — it is the only place that can see the bytes. A spec that sniffs inline at the HTTP
  endpoint is unimplementable here.

```
client → POST /api/uploads/sign      (authorize + CSRF + rate-limit; server makes key + presigned PUT/POST)
client → PUT/POST bytes → R2          (direct; web never sees bytes)
client → POST /api/uploads/complete  (authorize + CSRF; HEAD object → size/exists check → create row → emit)
                                       └─ emits photo.uploaded | vendor.document_uploaded
worker (media queue) ──────────────── scan → strip EXIF → derivatives → extract dims/duration → moderation hook
                                       (writes back to photos / vendor_documents via the owning mutation)
```

## What to build

### 1. `StorageProvider` interface + R2 adapter (`lib/storage/`)
Feature code depends on the **interface**, never the SDK. The adapter (`@aws-sdk/client-s3` against
R2's S3-compatible endpoint) is **worker-only** for processing/ZIP work; the **web** side uses only
the narrow presign/head/delete surface (so the heavy SDK never enters the request bundle — keep the
presign client lean or call it from a server-only module).

```ts
// lib/storage/provider.ts  — the contract (illustrative shape)
export type SignedUpload = { url: string; fields?: Record<string, string>; storageKey: string; expiresAt: Date }

export type StorageProvider = {
  // web: issue a scoped, short-lived upload target. Key is passed IN (server-generated, never client).
  createSignedUpload: (input: SignedUploadInput) => Promise<SignedUpload>
  // web + worker: verify object after client upload; authoritative size/existence.
  headObject: (storageKey: string) => Promise<{ size: number; contentType: string } | null>
  // worker: read/write bytes for processing + derivatives + ZIP.
  getObjectStream: (storageKey: string) => Promise<ReadableStream>
  putObject: (input: PutObjectInput) => Promise<void>          // { storageKey, body, contentType, cacheControl? }
  deleteObject: (storageKey: string) => Promise<void>
  // serving: short-lived signed GET for private docs/exports. Public gallery media uses the public base URL.
  createSignedDownload: (storageKey: string, ttlSeconds: number) => Promise<string>
  publicUrl: (storageKey: string) => string                    // public bucket base + key, for approved gallery media
}
```
- **Two buckets (or two key roots):** a **public** root for approved gallery media (served via
  `publicUrl` + `next/image`), and a **private** root for documents, exports, and *pending/rejected*
  media (served only via short-lived signed GET). Approval **moves/copies** a photo from private →
  public (or flips a key prefix the public bucket exposes). Never expose the private root publicly.
- Env (validated in `02` `lib/env.ts`): `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`,
  `R2_BUCKET_PRIVATE`, `R2_BUCKET_PUBLIC`, `R2_PUBLIC_BASE_URL`. Secrets never reach the client bundle.

### 2. Storage key strategy (server-generated, unguessable, tenant-scoped) — **owned here**
- **Always built server-side** from a server value + a fresh random id. The client never supplies a
  key or any path segment. **Reject** anything with `..`, leading `/`, or control chars (defense in
  depth — the scheme already prevents traversal).
- Scheme: `<root>/<weddingId>/<domain>/<uuid>/<variant><ext>` — `weddingId` is the tenant fence in
  the key itself, so a leaked key still can't address another wedding's namespace by guessing.

```
gallery/photos    (private until approved) gallery/<weddingId>/photos/<photoId>/original.jpg
                  (derivatives)            gallery/<weddingId>/photos/<photoId>/thumb.webp
                                           gallery/<weddingId>/photos/<photoId>/md.webp  (responsive sizes)
gallery/videos                             gallery/<weddingId>/videos/<photoId>/source.mp4
                                           gallery/<weddingId>/videos/<photoId>/poster.webp
vendor documents  (always private)         docs/<weddingId>/vendors/<vendorId>/<documentId>/<safeName>.pdf
gallery exports   (private, expiring)      exports/<weddingId>/gallery/<exportId>.zip
```
- `<safeName>` is a **server-sanitized** slug of the original filename (keep the original in the DB
  `filename` column for display; the key never depends on raw client input).
- Extension is chosen from the **sniffed** type in the worker, not the client's claim.

### 3. Upload endpoints (`app/api/uploads/`) — both are mutations
Both are **non-GET**, so **CSRF + `authorize()` + `uploadInit` rate-limit** apply to **each**. The
endpoint is **discriminated by `kind`**, which drives capability, key prefix, allowed types, and the
size cap.

```ts
// validation (Zod) — discriminated union, types via z.infer
const uploadKind = z.enum(['gallery-photo', 'gallery-video', 'vendor-document'])
const signUploadSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('gallery-photo'),   weddingId: z.string().uuid(), declaredType: z.string(), declaredSize: z.number().int().positive() }),
  z.object({ kind: z.literal('gallery-video'),   weddingId: z.string().uuid(), declaredType: z.string(), declaredSize: z.number().int().positive() }),
  z.object({ kind: z.literal('vendor-document'), weddingId: z.string().uuid(), vendorId: z.string().uuid(), declaredType: z.string(), declaredSize: z.number().int().positive() }),
])
```

- **`POST /api/uploads/sign`** — validate → resolve principal → `authorize` (**`gallery.upload`**
  for `gallery-*` guest scope; **`vendor.manage`** for `vendor-document` member scope) → rate-limit
  `uploadInit` (keyed by principal/weddingId) → enforce **per-kind allowlist + size cap** against the
  *declared* values (cheap reject; real check is later) → **generate the storage key** (§2) →
  `createSignedUpload` → return `{ uploadUrl/fields, storageKey, expiresAt }`. The key is bound to an
  opaque, **server-signed upload ticket** (see note) so `/complete` can't be pointed at an arbitrary key.
- **`POST /api/uploads/complete`** — validate `{ kind, weddingId, storageKey, uploadTicket, …meta }`
  → re-`authorize` (same capability) → **verify the ticket** (key matches what we signed, not expired)
  → `headObject` (object exists; **actual size ≤ cap**, else `deleteObject` + reject) → create the
  owning row (`photos` / `vendor_documents`, status `pending`) → emit `photo.uploaded` /
  `vendor.document_uploaded`. Returns the created row id; **never** the raw storage URL for private media.
- **Per-kind limits (illustrative, from env):** `gallery-photo` ≤ ~25 MB, image/jpeg|png|webp|heic;
  `gallery-video` ≤ ~200 MB, video/mp4|quicktime; `vendor-document` ≤ ~20 MB, application/pdf +
  image/jpeg|png. Allowlist is by **declared then sniffed** type; both must pass.

> **Upload ticket vs new Redis key:** prefer a **stateless server-signed token** (HMAC of
> `{ storageKey, weddingId, kind, principalId, exp }`) returned by `/sign` and re-verified at
> `/complete` — no new Redis namespace, no schema. If a stored ticket is preferred instead, that
> needs a Redis key in `00 §5` first (flagged in the handoff). Default: stateless HMAC ticket.

### 4. Worker processing — the `media` queue pipeline
One job per uploaded object; **`jobId` derived from the storage key** for idempotency (redelivery
no-ops). Payload Zod-parsed on receive (`05` convention). Runs **strictly in this order** — scan
*before* spending CPU on derivatives:

```ts
const processMediaJob = z.object({
  weddingId:   z.string().uuid(),
  storageKey:  z.string(),
  resourceKind: z.enum(['gallery-photo', 'gallery-video', 'vendor-document']),
  resourceId:  z.string().uuid(),  // photoId or vendorDocumentId — the row to write back to
})
```

1. **Scan (D11 placeholder).** `MalwareScanner.scan(storageKey) → clean | infected | unknown`.
   On `infected`: `deleteObject` + mark row `rejected` + stop. No-op adapter returns `clean` for now
   but the call site is wired so a real scanner drops in later.
2. **Sniff magic bytes** (e.g. `file-type`). If the real type isn't in the kind's allowlist, or the
   `HEAD` size exceeds the cap → `deleteObject` + mark `rejected` + stop. **This is the authoritative
   type/size gate.**
3. **Strip EXIF / GPS location** (privacy — guests shouldn't leak home coordinates). Images: re-encode
   via `sharp` without metadata. Video: strip location atoms during transcode.
4. **Derivatives.**
   - **Image** (`sharp`): a `thumb` + responsive `sm/md/lg` `.webp` sizes for `next/image`.
   - **Video**: a `poster.webp` frame + an optional normalized `mp4` transcode (poster always; full
     transcode behind a flag to bound worker cost).
   - **Document**: no derivatives (optional first-page preview later — out of scope).
5. **Extract** `width`/`height` (image/video) and `duration` (video).
6. **Moderation hook.** This file provides the hook; **`25` sets the policy**:
   - **auto-approve** → status `approved` immediately (then the approval move/copy to public, §6);
   - **manual-approval** → status stays `pending` for a moderator (`gallery.moderate`).
   Documents have **no** moderation gate (they're already member-only).
7. **Write back** `thumbnail_key` / responsive keys / `width` / `height` / `duration` / `status` to
   the owning row by **calling the owning feature's mutation** (`25` / `21`) — see the seam note below.

- **Isolation:** the handler catches its own errors, logs with `{ weddingId, storageKey }`, and
  rethrows only to let BullMQ retry. A poisoned file rejects cleanly; it never throws to a request.
- **`MalwareScanner` interface (placeholder):**
  ```ts
  export type ScanResult = 'clean' | 'infected' | 'unknown'
  export type MalwareScanner = { scan: (storageKey: string) => Promise<ScanResult> }
  // lib/storage/scanner-noop.ts → always 'clean' (D11 open; documented, not silent).
  ```

### 5. Ownership seam (write-back) — **no new canonical name invented here**
The pipeline must set processed fields on `photos` / `vendor_documents`, which this file does **not**
own, and `00 §4` has **no** "media.processed" event. Resolution: the worker **calls the owning
feature's mutation** (e.g. `attachProcessedMedia(...)` exposed by `25` / `21`), not a freshly coined
domain event. If `25`/`21` instead want a `*.processed` event for further fan-out, that event is
**added to `00 §4` first** (flagged in the handoff), never coined in this file.

### 6. Serving strategy — **from storage, never the app origin**
- **Approved gallery media:** lives in the **public** bucket; render with **`next/image`** pointing at
  `StorageProvider.publicUrl(key)` (configure the R2 host in `next.config` `images.remotePatterns`).
  Responsive `srcset` comes from the `sm/md/lg` derivatives; lazy-load below the fold; long
  `Cache-Control` (immutable keys). Approval is the only thing that moves a photo public.
- **Pending/rejected media + ALL documents + exports:** **private** bucket, served **only** via
  `createSignedDownload(key, ttlSeconds)` (short TTL, e.g. minutes) and **only after `authorize()`**:
  a thin route/loader (`gallery.moderate` for pending media; `vendor.manage`/`vendor.viewFinancials`
  for docs; the export's owner for ZIPs) resolves `weddingId` server-side, re-checks membership, then
  hands back a fresh signed URL. **The app never streams bytes itself.** Assume every id in the URL is
  attacker-controlled — re-check ownership before signing.

### 7. ZIP export — a `media` job (table owned by `25`)
Triggered by `gallery.export_requested` (emitted by `25`). The job:
- Sets the `gallery_exports` row (owned by `25`) to `building` (deterministic `jobId =
  gallery-export:<exportId>` → idempotent / single-flight via `withLock`).
- **Streams** only **approved** gallery items from storage into a ZIP and **streams the ZIP back into
  the private bucket** at `exports/<weddingId>/gallery/<exportId>.zip` (stream in/out — never buffer a
  whole wedding's media in memory).
- On success: set `gallery_exports.status = ready`, `storage_key`, and `expires_at` (e.g. 7 days),
  emit `gallery.export_ready` (→ `worker` notifies the requester). On failure: `status = failed`.
- **Download** is a short-lived signed GET gated by `authorize()` (requester/member of that wedding).
- **Expiry sweep:** the `maintenance` queue's repeatable sweep (`05`) deletes objects for
  `gallery_exports` past `expires_at` and marks them gone — exports don't linger in storage.

### 8. Events consumed/emitted (all already in `00 §4`)
- **Consumes:** `photo.uploaded` → enqueue media-process job; `vendor.document_uploaded` → enqueue
  media-process (scan + validate; no derivatives); `gallery.export_requested` → enqueue ZIP job.
- **Emits (from worker):** `gallery.export_ready`. (`photo.approved` / `photo.rejected` are emitted by
  `25` when moderation resolves; this file's pipeline can set status, `25` owns those emissions.)

## Security (this file)
- [ ] **Type:** declared-type allowlist at `/sign`; **authoritative magic-byte sniff in the worker**;
      mismatch ⇒ delete + reject. Never trust client MIME.
- [ ] **Size:** declared cap at `/sign`; **actual size re-checked** via `HEAD` at `/complete` and in
      the worker; over-cap ⇒ delete + reject.
- [ ] **Keys:** generated server-side, `weddingId`-scoped, unguessable; reject `..`/leading `/`/control
      chars; the client never supplies a key or path segment.
- [ ] **Auth:** `/sign` + `/complete` both run `authorize()` (correct capability per `kind`) **and**
      CSRF; both `uploadInit` rate-limited. The `/complete` upload ticket binds key↔principal↔wedding.
- [ ] **Serving:** approved media from the public bucket; everything else only via short-lived signed
      URLs **after** `authorize()`; app origin never proxies bytes.
- [ ] **Privacy:** EXIF/GPS stripped from all images/video before any serving.
- [ ] **Scan:** malware-scan step present (no-op adapter until D11); infected ⇒ delete + reject.
- [ ] **Secrets:** R2 credentials only via validated env; never in the client bundle or logs; no
      internal/storage/SDK error detail leaks to clients or guests.

## Testing
- **Unit:** key builder is tenant-scoped + traversal-safe (rejects `..`, absolute paths, control
  chars); per-`kind` allowlist + size-cap logic; upload-ticket HMAC verify (tampered key/expiry fails);
  filename sanitization.
- **Pipeline:** sniff rejects a file whose bytes don't match its declared type (a renamed `.exe`);
  EXIF/GPS is gone after processing; derivatives + dims/duration produced for a valid image/video;
  the **process job is idempotent** (run twice → one set of derivatives, one write-back).
- **Authorization:** a guest can sign a `gallery-photo` for **their** wedding but **not** a
  `vendor-document` and **not** another wedding; a member without `vendor.manage` is denied vendor docs;
  signed-download routes deny non-members (forged id/key) before signing.
- **Export:** ZIP job streams only **approved** items, is single-flight (`withLock`), idempotent;
  expired exports are swept; download is signed + authorized.

## Implementation steps
1. Env (`02`): R2 vars (private + public bucket, public base URL). `lib/storage/provider.ts` (interface).
2. `lib/storage/r2-adapter.ts` (S3 client vs R2; presign, head, get/put stream, delete, signed GET,
   public URL). Web side imports only the lean presign/head/delete surface.
3. `lib/storage/keys.ts` — server-side key builder (§2) + traversal-safe validator + filename sanitizer.
4. `lib/storage/upload-ticket.ts` — HMAC sign/verify (key↔kind↔principal↔wedding↔exp).
5. `lib/storage/scanner-noop.ts` + `MalwareScanner` interface (D11 placeholder).
6. `app/api/uploads/sign/route.ts` + `app/api/uploads/complete/route.ts` (validate → authorize → CSRF
   → rate-limit → key/ticket → presign / head+create+emit).
7. Worker job `media`: `worker`/feature job module — scan → sniff → strip EXIF → derivatives (`sharp` +
   video poster/transcode) → extract dims/duration → moderation hook → write-back via owning mutation.
8. ZIP export job on `media` (stream approved items → private bucket → `gallery.export_ready`);
   `maintenance` repeatable expiry sweep.
9. Signed-download helper/route gated by `authorize()`; `next.config` `images.remotePatterns` for the
   public R2 host.
10. Tests: keys/traversal, ticket, sniff/EXIF, idempotent processing, authorization, export streaming.

## Definition of done
- Inherits `README.md §6` (the applicable parts — this is shared infra: no feature UI/i18n/a11y of its
  own; those live in `21` / `25`). Plus the **Security** checklist above. Plus: feature code depends on
  `StorageProvider` (never the SDK); keys are server-generated + tenant-scoped + traversal-safe; the
  authoritative sniff + EXIF strip + size re-check run in the worker; approved media serves from the
  public bucket via `next/image`, everything else only via short-lived `authorize()`-gated signed URLs;
  the malware-scan step is wired (no-op until D11); the process + ZIP jobs are idempotent; exports
  expire and are swept.

## Out of scope / future
- Photo-feed UI, moderation queue UI, feed pagination/caching, and `photo.approved`/`rejected`
  emission → `25-wedding-feed-photos.md`. Vendor-document UI + listing → `21-vendor-management.md`.
- Document first-page preview thumbnails; on-the-fly image resizing service; face/NSFW auto-moderation;
  resumable/multipart uploads for very large videos → `33-future-backlog.md`.
- Real malware scanner (ClamAV sidecar vs hosted API) — pending **D11**.
