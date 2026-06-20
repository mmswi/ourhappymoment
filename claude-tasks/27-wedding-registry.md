# 27 — Wedding Registry  (project-features.md #17)

> Goal: a gift registry with three kinds — **cash gifts**, a **gift list**, and a **honeymoon fund**
> (target + progress). Couples manage items; guests view the registry and record a contribution.

## Status & dependencies
- Phase 5 (media/engagement/growth). Depends on: `01-data-model.md` (money minor units `§6`; guest
  sessions `§1`), `08` (tenancy), `07` (guest sessions, CSRF, rate limit), `10-media-and-storage.md`
  (item image upload), `06`/`05` (event + notify job), `11`, `12`. Surfaced on `18-wedding-website.md`.
- Blocks: nothing.
- **Decision gating this file: D8 — payments rail DEFERRED.** Real money movement is **out of MVP
  scope**. The MVP records **intent / manual confirmation only**. We define a `PaymentProvider`
  interface and keep `/api/webhooks/payments` as an **inert placeholder**; no vendor is picked. All
  other decisions locked (D4: images via R2 behind `StorageProvider`).

## Golden rules in focus
- Everything scoped to `weddingId`; couples gated by `registry.manage`, guests by `registry.contribute`
  (`00 §2`). Assume every id in a URL is attacker-controlled — re-resolve the item's wedding server-side.
- Money is integer **minor units + currency** (`01 §6`); progress math is pure and unit-tested.
  Item + contribution `currency` must equal `weddings.currency` (single-currency per wedding, `01 §6`).
- External payment work would be worker-only behind an interface — never inline, and not in MVP.

## User stories / acceptance scenarios
- As a **couple/planner**, I can add items of kind **cash**, **gift**, or **honeymoon_fund** (title,
  description, image, optional `url`/`target_minor`); reorder, hide, and archive them.
- For a **honeymoon_fund** item I set a **target** and see **progress** (`received_minor / target_minor`).
- I can **record an offline gift manually** (the Romanian cash-envelope case) — a contribution with no `guest_id`.
- As a **guest**, from my magic link I see the registry and **record a contribution** (amount + message),
  then see a thank-you.
- A contribution **notifies the couple** and updates the item's received amount (idempotently).

## Data model (Drizzle)
- Owns `registry_items` and `registry_contributions` (`00 §3`). Enums: `registry_kind`
  (`cash`/`gift`/`honeymoon_fund`), `registry_item_status` (`active`/`hidden`/`archived`),
  `registry_contribution_status` (`pending`/`confirmed`/`cancelled`) — all in `00 §7`.
- `received_minor` is a **denormalized cache of `SUM(amount_minor) WHERE status = 'confirmed'`** —
  recomputed, never incremented (see Events). `target_minor` is **required iff kind = honeymoon_fund**.

```ts
// features/registry/schema/registry-items.ts  (owned by 27)
export const registryItems = pgTable('registry_items', {
  id:           uuid('id').defaultRandom().primaryKey(),
  weddingId:    uuid('wedding_id').notNull().references(() => weddings.id, { onDelete: 'cascade' }),
  kind:         registryKindEnum('kind').notNull(),               // cash | gift | honeymoon_fund
  title:        text('title').notNull(),
  description:  text('description'),
  targetMinor:  integer('target_minor'),                          // required iff honeymoon_fund
  receivedMinor: integer('received_minor').notNull().default(0),  // = SUM(confirmed), recomputed
  currency:     text('currency').notNull().default('RON'),
  url:          text('url'),                                       // external link (gift kind)
  imageKey:     text('image_key'),                                // storage key via 10
  status:       registryItemStatusEnum('status').notNull().default('active'),
  sortOrder:    integer('sort_order').notNull().default(0),
  createdAt:    timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:    timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ byWedding: index('registry_items_wedding_idx').on(t.weddingId, t.sortOrder) }))

// features/registry/schema/registry-contributions.ts  (owned by 27)
export const registryContributions = pgTable('registry_contributions', {
  id:             uuid('id').defaultRandom().primaryKey(),
  weddingId:      uuid('wedding_id').notNull().references(() => weddings.id, { onDelete: 'cascade' }),
  registryItemId: uuid('registry_item_id').notNull().references(() => registryItems.id, { onDelete: 'cascade' }),
  guestId:        uuid('guest_id').references(() => guests.id, { onDelete: 'set null' }), // null = offline/manual
  amountMinor:    integer('amount_minor').notNull(),
  currency:       text('currency').notNull().default('RON'),      // must match the item's currency
  message:        text('message'),
  status:         registryContributionStatusEnum('status').notNull().default('pending'),
  createdAt:      timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:      timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byWedding: index('registry_contributions_wedding_idx').on(t.weddingId),
  byItem:    index('registry_contributions_item_idx').on(t.registryItemId, t.status),
}))
```
- Migration notes: enums first; `amount_minor > 0` and `target_minor > 0` check constraints; indexes
  `(wedding_id, sort_order)` on items, `wedding_id` + `(registry_item_id, status)` on contributions.

## Validation (Zod)
- `registryItemSchema` (kind, title, description?, targetMinor?, currency, url?, status, sortOrder) with
  a cross-field rule: `kind === 'honeymoon_fund'` ⇒ `targetMinor` required and `> 0`; `url` only for `gift`.
- `recordContributionSchema` (`registryItemId`, `amountMinor` positive int, `message?`). Currency and the
  item's wedding are resolved server-side, never trusted from input. Manual variant adds `guestId?`.
- Types via `z.infer`. The honeymoon `progress` helper takes `(receivedMinor, targetMinor)`.

## Server layer (`features/registry/server/`)
- `queries.ts`:
  - `listRegistryItems({ weddingId, includeHidden })` — ordered by `sort_order`; the couple view sees all
    statuses, the public/guest view only `active`. Returns DTOs with computed `progress` for funds.
  - `getRegistryForSite(weddingId)` — read-through `cache:registry` for the public site (`18`).
- `mutations.ts`: `createRegistryItem`, `updateRegistryItem`, `reorderRegistryItems`, `archiveRegistryItem`;
  `recordContribution` (insert a contribution row; currency must equal the item's, same wedding);
  `recomputeReceivedMinor(itemId)` — sets `received_minor = SUM(amount_minor) WHERE status='confirmed'`;
  `setContributionStatus`. No auth/events here (callers do those).
- `actions.ts`:
  - `createRegistryItemAction` / `updateRegistryItemAction` / `reorderRegistryItemsAction` /
    `archiveRegistryItemAction` — authorize `registry.manage` → mutate → revalidate `cache:registry`.
  - `recordContributionAction` (guest pipeline `00 §1.1`): validate → `authorizeGuest` (resolve session →
    `weddingId` + `guestId`; **rate-limited** `registryContribute`) → `recordContribution` → emit
    `registry.contribution_received` → revalidate.
  - `recordManualContributionAction` — couple path; authorize `registry.manage`; `guestId` null; may insert
    directly as `confirmed`; emits the same event.
  - `confirmContributionAction({ weddingId, contributionId })` — authorize `registry.manage`; flips
    `pending → confirmed` (the manual confirmation step that stands in for a real payment); emits the event.

## Events
- Emit: `registry.contribution_received` (`00 §4`); payload carries `weddingId`, `registryItemId`,
  `contributionId`, `status`. Fired on guest submit, manual record, and confirm.
- Consume (handler, idempotent): always `recomputeReceivedMinor(itemId)` — re-reads the confirmed SUM, so
  a pending pledge leaves the total unchanged (an increment would double-count on retry and break the `§6`
  idempotency bar) — then invalidate `cache:registry` and **notify the couple** (`09`/`messaging`). A
  pending pledge **is** notified (so the couple knows to confirm it when the cash arrives); the message
  copy reflects pending vs confirmed.

## Background jobs
- No registry-specific media job (10 owns image processing). The notify-couple send runs on the
  `messaging` queue via `09`.
- **Payments deferred behind an interface (D8) — MVP records intent only.** `lib/payments/` would hold a
  `PaymentProvider` interface (parallel to `Email`/`WhatsApp`/`Storage`/`Ai`), adapter chosen when D8
  resolves, running **worker-only**; feature code depends on the interface. MVP ships **no adapter** — a
  contribution is an intent confirmed manually by the couple. When D8 lands, a `payments` flow verifies
  provider webhooks and confirms contributions.
```ts
// lib/payments/provider.ts  (interface only in MVP; no adapter wired)
export type PaymentIntent = { contributionId: string; amountMinor: number; currency: string }
export type PaymentProvider = {
  createIntent: (input: PaymentIntent) => Promise<{ providerRef: string; redirectUrl?: string }>
  verifyWebhook: (raw: string, signature: string) => Promise<{ contributionId: string; succeeded: boolean }>
}
```

## Caching
- `ourhappymoment:cache:registry:<weddingId>` (`00 §5`, TTL hours) holds the public registry payload
  (active items + progress). Invalidated on every item write and on `registry.contribution_received`.
  Cold cache must recompute identically from Postgres (`received_minor` + items).

## Routes & UI
- Public/guest: `/(public)/[weddingSlug]/registry` — server component listing active items; honeymoon-fund
  cards show a progress bar; the contribute dialog is the only `'use client'` leaf. The wedding website
  (`18`, "gift preferences") **links here** — that file references this surface; we do not edit it.
- Couple: `/(app)/weddings/[weddingId]/registry` — server component: item list (add/edit/reorder/hide),
  per-item contributions, a **record-manual-gift** form, and a **confirm** action on pending pledges.
- API: `/api/webhooks/payments` (`00 §6`) is an **inert placeholder** — disabled (`501`) until D8;
  signature verification + idempotent confirm are future work.
- States: empty (CTA to add first item), loading (Suspense skeletons), error (typed), contribution success.

## i18n
- Namespace `registry.*`. Kinds, statuses, labels, the contribute dialog, the thank-you, and progress
  ("X of Y") all localized. Amounts formatted via the money formatter (`11`) at render only.

## Security & authorization
- Authorization matrix: `registry.manage` = newlywed/planner (`O`); `registry.contribute` = guest (`S`)
  (`00 §2`). Every action re-resolves the item's `weddingId` server-side — an id in the URL is attacker-controlled.
- A guest can only contribute within their own wedding (`01 §1`); never read or mutate items as a manager.
- Rate-limit `registryContribute` (Redis, `04`). Image upload validated server-side via `10` (sign/complete),
  gated by `registry.manage`. Currency cross-checked against the item. CSRF on mutations; no internal error leaks.

## Accessibility
- The progress bar uses `role="progressbar"` with `aria-valuenow/min/max` and a text equivalent (not
  color alone). The contribute dialog traps + restores focus, every field has a real `<label>`, the amount
  input is numeric/labeled with currency, errors are associated + `aria-live`, focus moves to the thank-you
  heading on success. Reorder controls are keyboard-operable.

## Performance
- Registry list indexed by `(wedding_id, sort_order)`; the public page reads the `cache:registry` key.
  `received_minor` is denormalized so progress needs no per-render SUM. Item images via `next/image`. The
  contribute dialog is lazy-loaded (`next/dynamic`); the rest is server-rendered.

## Testing
- Unit (money math = priority): `progress(receivedMinor, targetMinor)` clamped 0–100%, target=0/null guard;
  honeymoon-fund target-required rule; currency-match rule; the confirmed-SUM equals `received_minor`.
- Integration: guest records a contribution → event → `received_minor` recomputed → couple notified;
  manual offline gift (no `guestId`); pending→confirm flips progress; cold-cache recompute matches.
- Authorization + idempotency: a guest cannot manage items; re-delivering `registry.contribution_received`
  leaves `received_minor` unchanged (recompute is idempotent).

## Implementation steps
1. Enums + `registry_items` + `registry_contributions` (migration, check constraints, indexes).
2. Zod schemas (item + contribution + manual) with the honeymoon-target and currency-match rules.
3. `progress` pure helper + tally-style money unit tests FIRST.
4. Queries (`listRegistryItems`, cached `getRegistryForSite`) + mutations (CRUD, `recordContribution`,
   `recomputeReceivedMinor`, `setContributionStatus`).
5. Actions: manage (create/update/reorder/archive), guest `recordContributionAction` (rate-limited),
   manual + confirm; emit `registry.contribution_received`; cache invalidation.
6. Event handler: recompute received (confirmed SUM) → invalidate cache → notify couple, idempotent.
7. `PaymentProvider` interface stub in `lib/payments/`; keep `/api/webhooks/payments` inert (501).
8. UI: couple management page + public registry page (progress bars, contribute dialog). Link from `18`.
9. Tests (above).

## Definition of done
- Inherits `README.md §6`. Plus: three kinds supported; honeymoon-fund target + progress correct;
  couples manage via `registry.manage`, guests contribute via `registry.contribute`; manual offline gifts
  recorded with no `guestId`; `received_minor` is the recomputed confirmed SUM (idempotent under retry);
  `registry.contribution_received` notifies the couple; **real payment processing is deferred behind the
  `PaymentProvider` interface and `/api/webhooks/payments` is an inert placeholder**; registry surfaced on
  the public site and cached with invalidation.

## Out of scope / future
- Real payment capture (Stripe/Revolut/bank rail), refunds, payout reconciliation — gated on **D8**;
  capture in `33-future-backlog.md`. Group/split gifts, "fully funded" auto-hide, contributor public
  wall, thank-you-note automation — future.
