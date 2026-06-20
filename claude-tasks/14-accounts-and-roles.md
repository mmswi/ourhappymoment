# 14 — Accounts & Roles  (project-features.md #1)

> Goal: account registration/login for **newlyweds** and **planners**, role-aware dashboards, and
> the onboarding that creates the first wedding. Guests have no account (they enter via magic link).

## Status & dependencies
- Phase 2 (spine). Depends on: `07-auth-sessions-and-rbac.md`, `08-multitenancy-weddings-members.md`,
  `11-i18n.md`, `12-design-system-and-a11y.md`, `13-observability-and-errors.md`.
- Blocks: every authenticated surface (all `/(app)` features).
- Decisions gating: none locked open.

## Golden rules in focus
- Authorize on the server every time; membership (not the URL) grants access.
- Server Components by default; `'use client'` only for the auth forms' live validation.
- Validate every boundary with Zod; never log/return password material.

## User stories / acceptance scenarios
- As a **newlywed**, I can register, log in, and create my wedding, landing on its dashboard.
- As a **planner**, I can register, log in, and see a dashboard of **all my weddings** with upcoming
  events, and create a wedding **on behalf of a client**.
- As either, I can invite a co-owner or a planner to a wedding (member management → `08`).
- As either, I can log out; my session ends; protected pages redirect to login.
- I can switch the interface language (ro/en) and it persists to my account.

## Data model (Drizzle)
- `users` (frozen in `01 §2` — owned jointly here + `07`): `email` citext unique, `password_hash`
  (argon2id), `name`, `locale`, `created_at`, `updated_at`.
- Reuses `weddings` + `wedding_members` (`01 §2`, `08`). **No new tables** unless email verification
  is added (see Out of scope).
- The newlywed-vs-planner distinction is the **role on a wedding** (`wedding_members.role`), not a
  column on `users` — a person could be a planner on one wedding and a newlywed on their own. (If a
  product-level "account type" is later needed for billing, add it to `users` then.)

## Validation (Zod)
- `registerSchema` (name, email, password with strength rules, locale), `loginSchema`,
  `updateProfileSchema` (name, locale), `changePasswordSchema`. Types via `z.infer`.

## Server layer (`features/accounts/server/`)
- `queries.ts`: `getCurrentUser(session)`, `listMyWeddings(userId)` (dashboard), `getUpcomingEvents(userId)`
  (planner: weddings ordered by `event_date`, soonest first).
- `mutations.ts`: `createUser` (hash via `07`), `updateProfile`, `changePassword`.
- `actions.ts` (pipeline `00 §1.1`):
  - `registerAction` — validate → create user → create session → (optional) redirect into wedding
    creation. Rate-limited (registration) to deter abuse.
  - `loginAction` — validate → verify password (`07`) → create session. Rate-limited; generic
    error on bad credentials (no user-enumeration).
  - `logoutAction` — destroy session.
  - `updateProfileAction`, `changePasswordAction`.
  - Wedding creation is `createWeddingAction` from `08` (reused here in onboarding).

## Events
- Emit: none unique here (wedding creation/member invite events live in `08`).
- Consume: none.

## Routes & UI
- `/(app)/register`, `/(app)/login` — client forms (live validation), server actions submit.
- `/(app)/dashboard` — **server component**; role-aware:
  - newlywed with one wedding → that wedding's overview (or a switcher if several).
  - planner → grid of weddings + an "upcoming events" rail (next ceremonies, ordered), + "create wedding".
- `/(app)/onboarding` — first-run wedding creation (couple names, date, locale) → `createWeddingAction`.
- `/(app)/settings` — profile + language + password.
- App shell: authenticated layout with nav, the active wedding context, locale switcher, logout.
- States: loading (Suspense skeletons), empty (planner with no weddings → CTA), error (typed,
  announced).

## i18n
- Namespace `accounts.*`, `dashboard.*`, `auth.*`. No hard-coded strings; locale persists to `users.locale`.

## Security & authorization
- `register`/`login` rate-limited (`04`); Argon2id; generic auth errors (no enumeration); CSRF on all
  actions; session cookie httpOnly/Secure/SameSite=Lax.
- The dashboard lists **only** weddings the user is a member of (`08` queries enforce it).
- Capabilities: `wedding.create`, `member.manage` per `00 §2` (newlywed/planner only).

## Accessibility
- Real `<label>`s; password reveal toggle is keyboard-operable + labeled; errors `aria-live` and
  associated; focus moves to the first error on failed submit and to the dashboard heading after login.

## Performance
- Dashboard data fetched server-side in parallel (weddings + upcoming) — no waterfalls; paginate if a
  planner has many weddings.

## Testing
- Unit: password strength validation; upcoming-events ordering.
- Integration: register→login→logout; a user cannot see another user's weddings; rate limits trip.
- Authorization: non-member cannot reach `/(app)/weddings/[id]` (covered centrally by `07`/`08`).

## Implementation steps
1. `registerSchema`/`loginSchema`/profile schemas.
2. `createUser`/`updateProfile`/`changePassword` mutations (Argon2id via `07`).
3. `register`/`login`/`logout`/profile actions (rate-limited, CSRF).
4. App shell layout + locale switcher + logout.
5. Role-aware `/dashboard` (newlywed vs planner) + onboarding (reuse `createWeddingAction`).
6. Settings page.
7. Tests (above).

## Definition of done
- Inherits `README.md §6`. Plus: newlywed and planner can register/login/logout, create weddings,
  and see only their own; planner dashboard shows upcoming events; locale persists; no user
  enumeration; auth endpoints rate-limited.

## Out of scope / future
- Email verification + password reset (recommended fast-follow; needs `09` messaging — add a
  `users.email_verified_at` + reset tokens then). Billing/subscription tier (`32` pro tier). SSO.
