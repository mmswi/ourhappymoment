# 02 — Scaffolding & Tooling  (foundation — no project-features.md number)

> Stand up the Next.js (App Router) + TypeScript-strict codebase, the two-process `web` + `worker`
> split, Bun tooling, Biome lint/format wired to the golden rules, and Zod-validated env — the
> foundation every later file imports.

## Status & dependencies
- **Phase 1 — Foundation.** First file written; depends only on `00-conventions-and-registry.md`
  and `01-data-model.md`.
- **Blocks:** everything. `03-database-drizzle.md`, `04-redis-cache-and-ratelimit.md`,
  `05-queue-and-worker.md`, `06-event-bus-and-registry.md` all build on this skeleton.
- **Milestone:** this is the bulk of **M0 — Walking skeleton** (README §8). 02's slice = app boots,
  worker boots, env validated, CI green. The "one trivial event round-trips" half of M0 is owned by
  `05`/`06`; do **not** claim it here.
- **Decisions:** D1 (Tailwind), D5 (Anthropic Claude) locked. **D7 (hosting/deploy) is ⛔ open** —
  build config that does **not** hard-depend on a host (no platform adapter, no edge runtime, no
  vendor-specific build step). `start` runs a plain long-lived Node server; deployment is wired when
  D7 resolves. Tokens themselves live in `12-design-system-and-a11y.md`; here we only wire Tailwind up.

## Golden rules in focus
The rules this file makes mechanically true for the whole repo:
1. **#1 ESM + named exports only** — Biome `noDefaultExport`, with one **explicit, narrow exception**
   for Next.js route-segment files (see §"The Next.js default-export exception").
2. **#2 No barrel files** — Biome `noBarrelFile` + `noReExportAll` + `noNamespaceImport`.
3. **#3 Arrow functions only** — Biome `useArrowFunction` (partial: expressions only; declarations are
   review-only — see the enforce/review table).
4. **#6 Server Components by default** — `'use client'` never appears in the skeleton; React Server
   Components are the default. Client boundaries are added leafward by feature files.
5. **#7 Validate every boundary with Zod** — applied here to **env** (`lib/env.ts`), validated at
   startup, with secrets kept out of the client bundle.

## Acceptance scenarios (the walking skeleton)
These are 02's Definition-of-Done checks; they replace the user-stories section for this infra file.
- As a developer, `bun run dev` boots the Next.js `web` app and serves a minimal page at `/`.
- As a developer, `bun run worker` boots `worker/main.ts`, validates env, logs `worker ready`, and
  stays alive (it does not yet consume queues — that is `05`).
- As a developer, a **missing or malformed** required env var makes **both** `web` and `worker`
  **fail fast at startup** with a readable Zod error (not a runtime surprise later).
- As a developer, `bun run typecheck`, `bun run lint`, `bun run test`, and `bun run build` all pass
  locally and in CI on a clean checkout.
- As a reviewer, a default export outside the allowed route-segment files, a barrel `index.ts`, or a
  `import * as` namespace import **fails lint**.

## The `src/` structure (from `/CLAUDE.md`)
Create the tree exactly as the contract specifies. `worker/` sits at the **repo root**, sibling to
`src/`, sharing one codebase and one tsconfig.

```
.
├─ src/
│  ├─ app/                      # Next.js routes ONLY — thin; delegate to features/server
│  │  ├─ (public)/[weddingSlug]/
│  │  ├─ (app)/
│  │  ├─ i/[token]/
│  │  ├─ api/
│  │  ├─ layout.tsx             # root layout  (Next requires default export — see exception)
│  │  └─ page.tsx               # skeleton landing  (Next requires default export — see exception)
│  ├─ features/                 # feature-first; each: server/ events/ schema/ components/ …
│  ├─ lib/
│  │  ├─ db/                    # filled by 03
│  │  ├─ redis/                 # filled by 04
│  │  ├─ events/                # filled by 06
│  │  ├─ queue/                 # filled by 05
│  │  ├─ auth/                  # filled by 07
│  │  ├─ env-core.ts            # THIS FILE — schema + loadServerEnv (no server-only guard)
│  │  ├─ env.ts                 # THIS FILE — server-only re-export for Server Components
│  │  └─ env-client.ts          # THIS FILE — clientEnv (NEXT_PUBLIC_* only)
│  ├─ components/               # shared, domain-agnostic primitives
│  └─ i18n/                     # filled by 11
├─ worker/
│  └─ main.ts                   # worker process entrypoint (consumes queues from 05 onward)
├─ src/instrumentation.ts       # Next register() hook — validates serverEnv on web boot
├─ biome.json
├─ next.config.ts               # named config object; default export is the documented exception
├─ tailwind.config.ts           # tokens wired in 12
├─ postcss.config.mjs
├─ drizzle.config.ts            # shape here; 03 fleshes out
├─ tsconfig.json
└─ package.json
```

**Server-module contract (from `00 §1.3`, stated, not built here):** every feature later uses
`features/<x>/server/{queries,mutations,actions}.ts`, `features/<x>/events/<event>.ts`,
`features/<x>/schema/<table>.ts`, `features/<x>/validation.ts`, `features/<x>/types.ts`. All
`server/` modules carry `import 'server-only'`; UI never imports the Drizzle client. **No file
re-exports a folder.** This file only creates the empty `features/` and `lib/` folders + the seams.

## The Next.js default-export exception
Golden rule #1 says "no default exports anywhere." Next.js App Router **requires** default exports
for route-segment files: `app/**/{page,layout,loading,error,not-found,template,default}.tsx`, plus
`next.config.*`, `instrumentation.ts`'s `register` is a **named** export (fine), and `route.ts`
handlers use **named** `GET`/`POST` (fine). Resolution:
- This is the **single sanctioned exception**, scoped to those route-segment files and `next.config.*`.
- Biome `noDefaultExport` is enabled repo-wide and **excluded via `overrides`** for exactly those
  globs (below). Everywhere else, a default export is a lint error.
- Feature `server/` code, `lib/`, `components/`, `worker/`, and `route.ts` handlers stay 100%
  named-arrow. Showing a named export for a `page.tsx` would be non-functional, so the skeleton
  `page.tsx`/`layout.tsx` use `export default`.

## Validation — env (Zod, validated at startup)
**Three modules**, deliberately split. The trap: `import 'server-only'` works via the `react-server`
export condition that **only Next's bundler sets** — so a `server-only` module imported by the
standalone worker (`bun run worker/main.ts`) resolves to the throw-stub and **crashes the worker on
boot**. So the schema + parse live in a guard-free **core** module that *both* boot paths import; a
thin `server-only` `env.ts` re-exposes it for Server Components. Secrets still never reach the client:
client code imports only `env-client.ts` (`NEXT_PUBLIC_*`), and the server schema is never reachable
from a `'use client'` module.

```ts
// src/lib/env-core.ts  — NO 'server-only' guard (the worker imports this directly).
import { z } from 'zod'

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // data layer
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  // auth (07): session signing + Argon2id params
  SESSION_SECRET: z.string().min(32),
  ARGON2_MEMORY_KIB: z.coerce.number().int().positive().default(19456),
  ARGON2_TIME_COST: z.coerce.number().int().positive().default(2),
  ARGON2_PARALLELISM: z.coerce.number().int().positive().default(1),
  // providers — all worker-only, behind interfaces (README §3). Optional in dev/test.
  RESEND_API_KEY: z.string().optional(),
  WHATSAPP_ACCESS_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
})

export type ServerEnv = z.infer<typeof serverEnvSchema>

// pure given an injected source; throws a readable, secret-free error (field paths, not values).
export const loadServerEnv = (source: NodeJS.ProcessEnv = process.env): ServerEnv => {
  const result = serverEnvSchema.safeParse(source)
  const isValid = result.success
  if (!isValid) throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`)
  return result.data
}
```

```ts
// src/lib/env.ts  — server-only convenience for Server Components / actions.
import 'server-only'
import { loadServerEnv } from '@/lib/env-core'
export const serverEnv = loadServerEnv()  // parsed once, on import (in the Next graph only)
```

```ts
// src/lib/env-client.ts  — NO 'server-only'; safe in 'use client' components.
import { z } from 'zod'
const clientEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url(),
  NEXT_PUBLIC_DEFAULT_LOCALE: z.enum(['ro', 'en']).default('ro'),
})
export const clientEnv = clientEnvSchema.parse({
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  NEXT_PUBLIC_DEFAULT_LOCALE: process.env.NEXT_PUBLIC_DEFAULT_LOCALE,
})
export type ClientEnv = z.infer<typeof clientEnvSchema>
```

**"Validated at startup" = call `loadServerEnv()` at each boot so a bad env crashes immediately:**
- **web:** `src/instrumentation.ts` exports a named `register` that calls `loadServerEnv()` (forcing
  the parse before the first request). Enable `experimental.instrumentationHook` if the Next version
  needs it.
- **worker:** the first lines of `worker/main.ts` call `loadServerEnv()` (importing `env-core`, **not**
  the `server-only` `env.ts`).

Keep `.env.example` listing every key (no values). Real `.env` is git-ignored. Nothing secret ever
appears in `clientEnv`, in `'use client'` files, or in logs.

## tsconfig & path alias
`strict: true` and `@/` → `src/`. The `include` and the alias must span **both** `src` and `worker`
so the worker shares types and resolves `@/lib/...`.

```jsonc
// tsconfig.json (shape)
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "target": "ES2022",
    "jsx": "preserve",
    "noEmit": true,
    "verbatimModuleSyntax": true,
    "paths": { "@/*": ["./src/*"] },
    "plugins": [{ "name": "next" }]
  },
  "include": ["src", "worker", "next-env.d.ts", "**/*.ts", "**/*.tsx"],
  "exclude": ["node_modules"]
}
```

Ensure `bun test` honors these `paths` (Bun reads tsconfig `paths`; verify `@/…` resolves from
`worker/` and test files).

## Styling wiring (tokens belong to 12)
- Tailwind initialized: `tailwind.config.ts` + `postcss.config.mjs` + a single `globals.css` with the
  Tailwind layers, imported once in `app/layout.tsx`. **No tokens defined here** — `content` globs
  cover `src/**/*.{ts,tsx}`; the token theme is filled by `12-design-system-and-a11y.md`.
- **Fonts self-hosted via `next/font`** (no external font CDN; supports the offline/perf budget and
  CSP). Declare the font in `app/layout.tsx`; the concrete typeface is a `12` decision — wire the
  mechanism now, pick the face there.

## Biome — lint + format, enforcing the golden rules
Biome replaces ESLint + Prettier (single tool, fast, Bun-friendly). It is the lint/format gate in CI.

```jsonc
// biome.json (shape — rule availability grounded in Biome docs; treat as illustrative per README §9)
{
  "$schema": "https://biomejs.dev/schemas/2.0.0/schema.json",
  "vcs": { "enabled": true, "clientKind": "git", "useIgnoreFile": true },
  "files": { "includes": ["src/**", "worker/**", "*.ts"] },
  "formatter": { "enabled": true, "indentStyle": "space", "lineWidth": 100 },
  "linter": {
    "enabled": true,
    "rules": {
      "recommended": true,
      "style": {
        "noDefaultExport": "error",         // golden rule #1
        "noNamespaceImport": "error",       // golden rule #2 (no import * as)
        "useNamingConvention": "warn",
        "useFilenamingConvention": {        // kebab-case files
          "level": "error",
          "options": { "filenameCases": ["kebab-case"], "strictCase": false }
        }
      },
      "performance": {
        "noBarrelFile": "error",            // golden rule #2
        "noReExportAll": "error"            // golden rule #2 (export * from …)
      },
      "complexity": {
        "useArrowFunction": "error"         // golden rule #3 — see caveat below
      }
    }
  },
  "overrides": [
    {
      // THE sanctioned default-export exception (route-segment files + next.config).
      // instrumentation.ts is NOT here — its `register` is a named export.
      "includes": [
        "src/app/**/{page,layout,loading,error,not-found,template,default}.tsx",
        "next.config.ts"
      ],
      "linter": { "rules": { "style": { "noDefaultExport": "off" } } }
    }
  ]
}
```

### What Biome enforces vs. what stays review-only
Grounded in Biome's rule reference — split by what is mechanically decidable.

| Golden rule | Biome rule | Enforced? |
|---|---|---|
| #1 No default exports | `style/noDefaultExport` (off by default → enabled) | ✅ enforced (except sanctioned route-segment globs) |
| #2 No barrel files | `performance/noBarrelFile` | ✅ enforced |
| #2 No `export * from` re-exports | `performance/noReExportAll` | ✅ enforced |
| #2 No `import * as` namespace imports | `style/noNamespaceImport` | ✅ enforced |
| #3 Arrow over **function expressions** | `complexity/useArrowFunction` (recommended) | ⚠️ **partial** — converts expressions only |
| #3 Ban top-level `function` **declarations** | — | ❌ **review-only** (the rule explicitly does **not** touch top-level declarations) |
| kebab-case filenames | `style/useFilenamingConvention` | ✅ enforced |
| PascalCase components / camelCase identifiers | `style/useNamingConvention` | 🟡 partial (warn; component-naming nuance is review-assisted) |
| #4 Destructure object args at 3+ params | — | ❌ review-only |
| #5 Positive boolean names | — | ❌ review-only |
| #5 Named condition consts before branching | — | ❌ review-only |
| #6 RSC-by-default / leafward `'use client'` | — | ❌ review-only (architectural) |

**Be honest in PR review:** the master plan says Biome enforces the rules "where it can" — the
arrow-**declaration** ban and the args/boolean/condition rules are **not** machine-checkable here, so
they are caught in review, not by lint. Don't claim full enforcement.

## Package scripts (Bun)
Bun is **package manager + script runner + test runner only**. The **runtime stays Node** (per
`/CLAUDE.md`: long-lived server holding PG/Redis pools, plus the worker) — Bun scripts *launch* Node
processes; nothing runs on the Bun runtime. The worker is a Node process started via a Bun script.

```jsonc
// package.json "scripts"
{
  "dev": "next dev",                 // web (App Router) in dev
  "worker": "bun run worker/main.ts",// the SEPARATE worker process (Node-targeted entry)
  "build": "next build",             // host-agnostic build (D7 open — no platform adapter)
  "start": "next start",             // long-lived Node server
  "test": "bun test",                // Bun's test runner; honors tsconfig paths
  "lint": "biome check .",           // lint + format check (CI gate)
  "format": "biome check --write .", // apply fixes locally
  "typecheck": "tsc --noEmit",
  "db:generate": "drizzle-kit generate",  // drizzle.config.ts; 03 owns specifics
  "db:migrate": "drizzle-kit migrate"     // SQL migrations committed to repo (03)
}
```

`db:generate`/`db:migrate` point at `drizzle.config.ts` whose details are fleshed out in
`03-database-drizzle.md`; here they exist as seams. The worker script just validates env + logs
ready — queue consumption arrives in `05`.

## CI — quality gates only (deploy gated on D7)
A single workflow on push / PR runs, on a clean checkout, with Bun:
1. `bun install --frozen-lockfile`
2. `bun run lint`  (Biome: format + the rules above)
3. `bun run typecheck`
4. `bun run test`
5. `bun run build`

Postgres + Redis services are provided to CI for later phases (03+); the M0 skeleton needs them only
once `03`/`04` land. **No deploy/publish step** until D7 is decided — CI proves the code is healthy,
not where it runs.

## Routes & UI (skeleton only)
- `app/layout.tsx` — root layout: `<html lang>` set from `NEXT_PUBLIC_DEFAULT_LOCALE`, `next/font`
  applied, `globals.css` imported. Default export (sanctioned).
- `app/page.tsx` — a minimal **Server Component** landing page proving the app renders. Default
  export (sanctioned). No `'use client'` anywhere in the skeleton.
- No feature routes yet; the route groups `(public)`, `(app)`, `i/[token]`, `api/` exist as empty
  segments to be filled by their owning files.

## Security
- **Secrets only via env, validated at startup** (`serverEnv`), guarded by `import 'server-only'`;
  `clientEnv` holds only `NEXT_PUBLIC_*`. A secret can never reach a `'use client'` module — that's a
  build-time guarantee from the server-only import boundary, not a convention.
- Nothing secret in logs: the env parse error prints field paths via `z.prettifyError`, never values.
- `.env` git-ignored; `.env.example` documents keys with no values.
- Security headers (CSP, etc.) are scaffolded in `next.config.ts` as a baseline and tightened by the
  features that serve user media (`10`) and embed providers; here, set a conservative default and a
  CSP that permits self-hosted fonts (no external font origin).

## Performance
- **RSC-first:** the skeleton ships effectively zero client JS (no `'use client'`).
- **Bundle discipline:** named imports only (no barrels — also *why* we ban them) keeps tree-shaking
  effective; Biome's barrel rules protect this from day one.
- `next/image` and `next/font` are the mandated media/font mechanisms (wired here; used by features).

## Testing
- **Tooling smoke test (this file):** one `bun test` proving the runner + `@/` path alias resolve
  (e.g. import a trivial pure helper via `@/lib/...` and assert). Confirms CI's `test` step is real.
- **Env validation test:** parsing the env schema with a missing required key throws a readable,
  secret-free error; a complete fixture parses cleanly. (`serverEnv` parse is pure given an injected
  `process.env`-like object.)
- Domain/integration tests belong to the feature files; 02 only proves the harness works.

## Implementation steps
1. `bun init`; set `package.json` to ESM (`"type": "module"`), add the scripts above.
2. Add Next.js (App Router) + React + TypeScript; create `tsconfig.json` (strict, `@/` alias,
   `include` covering `src` + `worker`).
3. Create the full `src/` tree + `worker/main.ts` (empty seam dirs for `db/redis/events/queue/auth`,
   `features/`, `components/`, `i18n/`).
4. Write `app/layout.tsx` + `app/page.tsx` (Server Components; sanctioned default exports);
   `globals.css` + `next/font`.
5. Add Tailwind (`tailwind.config.ts`, `postcss.config.mjs`) — wiring only; tokens deferred to `12`.
6. Write `lib/env-core.ts` (schema + `loadServerEnv`, **no** `server-only`), `lib/env.ts`
   (`server-only` re-export of `serverEnv`), and `lib/env-client.ts` (`clientEnv`); add `.env.example`.
7. Wire startup validation: `src/instrumentation.ts` `register` calls `loadServerEnv()`; the first
   lines of `worker/main.ts` call `loadServerEnv()` (via `env-core`, not the `server-only` `env.ts`),
   then log `worker ready` and stay alive.
8. Add `biome.json` with the rules + the route-segment `overrides`; run `bun run format`.
9. Add `next.config.ts` (host-agnostic; baseline security headers + CSP for self-hosted fonts) and a
   placeholder `drizzle.config.ts`.
10. Add the tooling smoke test + the env-validation test.
11. Add the CI workflow (install → lint → typecheck → test → build); confirm green on a clean clone.
12. Confirm acceptance scenarios: `bun run dev` serves `/`; `bun run worker` boots, validates env,
    logs ready; a missing required env var fails both boots fast.

## Definition of done
- [ ] All acceptance scenarios above pass.
- [ ] `web` boots and serves `/`; `worker` boots, validates env, logs `worker ready`, stays alive.
- [ ] Missing/invalid required env crashes **both** processes at startup with a readable, secret-free
      error.
- [ ] Biome enforces `noDefaultExport` (minus the sanctioned route-segment globs), `noBarrelFile`,
      `noReExportAll`, `noNamespaceImport`, `useArrowFunction`, kebab-case filenames; the
      enforce-vs-review split is documented and accurate.
- [ ] `tsc --noEmit`, `biome check`, `bun test`, `next build` all pass locally and in CI.
- [ ] `@/` alias resolves in `src`, `worker`, and tests; `strict: true`.
- [ ] No secret reachable from any `'use client'` module or the client bundle; `serverEnv` is
      `server-only`.
- [ ] Build/config have **no hard dependency on a host** (D7 still open); CI has no deploy step.
- [ ] **Inherits the cross-cutting Definition of Done — README §6** (the code-style, validation, and
      security items it can satisfy at this layer; tenancy/i18n/a11y items become live as features land).

## Out of scope / future
- Drizzle client + migrations (`03`), Redis client + cache/rate-limit (`04`), BullMQ queues + worker
  consumers + the trivial event round-trip (`05`/`06`), auth (`07`).
- Tailwind **tokens** and shared primitives + a11y baseline (`12`); concrete `next/font` typeface
  choice (`12`).
- i18n catalogs and locale routing (`11`).
- Hosting/deploy, secrets management, and the CI deploy step — **gated on D7**; revisit when decided.
