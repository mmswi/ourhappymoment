# 07 — Auth: Sessions, Magic Links, RBAC

> Goal: we own auth. Redis-backed opaque sessions, Argon2id passwords, signed single-use magic links
> for guests, CSRF on mutations, and one central resource-based authorization check used everywhere.

## Status & dependencies
- Phase 1 (foundation). Depends on: `03` (users table), `04` (sessions, rate limiter), `06` (emit
  `magiclink.*`). Co-built with `01-data-model.md` (identity) and `08` (membership).
- Blocks: `14-accounts`, every protected loader and mutation in the app.

## Golden rules in focus
- Authorize on the **server, every time**; never trust the client or a URL.
- Assume every id/slug/token in a request is **attacker-controlled** — re-check ownership server-side.
- Lock down magic-link scope hard (one wedding, one purpose, short TTL); assume links get forwarded.

## What to build

### 1. Passwords (`lib/auth/password.ts`)
- Argon2id hashing (`argon2` lib) with sane params (memory/time cost from env). `hashPassword`,
  `verifyPassword`. **Never** log or return password material; never put it in an error.

### 2. Sessions (`lib/auth/session.ts`, over `04`)
- **User session:** opaque random id (CSPRNG) in an `httpOnly`, `Secure`, `SameSite=Lax` cookie;
  data in Redis with **sliding TTL** (touch on use). No JWTs for app sessions.
- **Guest session:** created on magic-link verify; bound to `{ guestId, guestGroupId, weddingId,
  scope }`; short TTL; own cookie. A guest session **cannot** be elevated to a user session.
- `getPrincipal(request)` resolves the current principal: `user`, `guest`, or `anonymous`
  (`01 §1`). This is the single entry the app uses to know who's calling.

### 3. Magic links (`lib/auth/magic-link.ts`)
- `issueMagicLink({ weddingId, guestId, purpose })`:
  - generate a high-entropy token; store **only its hash** in `magic_links` with `expires_at`,
    `purpose` (`rsvp`/`gallery`/`info`/`all`), `issued_to`; single-use (`used_at`).
  - **rate-limited** (`rateLimit` preset `magicLinkIssue`, keyed by weddingId/issuer).
  - returns the short URL `/(public)/i/<token>` (`app.ro/i/X9DK72`); emit `magiclink.issued`.
- `verifyMagicLink(token)`:
  - **rate-limited** (`magicLinkVerify`, keyed by ip); constant-time compare against stored hash;
  - reject if expired or already used; on success mark single-use semantics (see note), create a
    **guest session** scoped to that guest's wedding, emit `magiclink.verified`.
  - Note: links are forwarded in practice — decide per `purpose` whether the token is strictly
    single-use or "session-establishing then reusable until expiry within rate limits". Default:
    establishing a guest session consumes a short-lived verify, but the household can re-open the
    link until `expires_at` (so a couple resending one link works). Document the chosen semantics.
- Scope invariant: a verified link grants access to **exactly one wedding's guest scope** and
  nothing else (`01 §1`).

### 4. CSRF (`lib/auth/csrf.ts`)
- Protect **all** mutations (Server Actions + non-GET route handlers): double-submit token or
  origin/secret check compatible with Server Actions. Reject on mismatch before any side effect.

### 5. RBAC — the central check (`lib/auth/rbac.ts`)
- `authorize({ principal, weddingId, capability }) → { ok: true } | { ok: false; error }`:
  - resolves whether the principal may perform `capability` on `weddingId` using the matrix in
    `00 §2`;
  - for a **user**: looks up the `wedding_members` row (role) — **membership is the grant**, never
    the slug;
  - for a **guest**: confirms the guest session's `weddingId` matches and the capability is a
    guest-scoped one (`*Own`, `viewFeed`, `upload`, `contribute`, `submitOwn`, ...);
  - returns a typed `unauthorized` error (an **expected** outcome — no stack trace to the client).
- Convenience wrappers used by the action pipeline: `authorizeMember({ request, weddingId, capability })`
  and `authorizeGuest(token | session)` that also resolve the principal in one call.
- **Every** mutation and protected loader calls this with a `weddingId` resolved server-side.

### 6. Cookies & headers
- Cookies: `httpOnly`, `Secure`, `SameSite=Lax`, scoped path. Security headers (CSP, HSTS,
  `X-Content-Type-Options`, `Referrer-Policy`, frame-ancestors) set centrally (middleware / config).

## Security checklist (this feature)
- [ ] Passwords Argon2id; never logged/returned.
- [ ] Sessions opaque + Redis + sliding TTL; cookies httpOnly/Secure/SameSite=Lax.
- [ ] Magic-link tokens stored hashed, TTL'd, rate-limited to issue **and** verify, single wedding scope.
- [ ] CSRF on every mutation.
- [ ] `authorize` is the one chokepoint; no handler trusts a slug/id without it.
- [ ] No internal error detail leaks to clients/guests.

## Testing
- Unit: password hash/verify; token hashing + constant-time compare; expired/used link rejected.
- Authorization matrix: for each `capability`, a member with the right role passes and everyone else
  (wrong role, non-member, guest, anonymous) is denied — **including a forged `weddingId`**.
- Guest scope: a guest session for wedding A cannot authorize anything on wedding B.
- Rate limiting: issue/verify throttle after the configured limit.

## Implementation steps
1. `lib/auth/password.ts` (Argon2id).
2. `lib/auth/session.ts` (user + guest sessions over `04`) + `getPrincipal`.
3. `lib/auth/magic-link.ts` (issue/verify, hashed tokens, rate-limited, scoped) + `magic_links` table.
4. `lib/auth/csrf.ts`.
5. `lib/auth/rbac.ts` — `authorize` + `authorizeMember` + `authorizeGuest`, driven by `00 §2`.
6. Security headers + cookie config (middleware).
7. Tests: matrix, guest scope, magic-link lifecycle, rate limits.

## Definition of done
- Inherits `README.md §6`. Plus the security checklist above; the authorization matrix test passes
  for every capability/role pair; a guest cannot cross weddings; magic links are hashed, scoped,
  TTL'd, and rate-limited on both issue and verify.
