# 01 — Frozen Shared Data Model

> **This file is frozen first and changed deliberately.** It defines the entities that *many*
> features read: identity, tenancy, the guest **household**, and the **RSVP grain**. Feature files
> **reference** these tables and the **derived-metric formulas** below — they must never re-decide
> "is RSVP per-person or per-household." A change here is a cross-cutting change: update this file,
> then every dependent feature file.

Depends on: `00-conventions-and-registry.md`. Co-built with `07-auth-sessions-and-rbac.md`,
`08-multitenancy-weddings-members.md`, `15-guest-management.md`, `16-rsvp-management.md`.

---

## 1. Identity: `principal = user | guest`

There are two kinds of authenticated subject. They are **disjoint**.

```
            ┌──────────────── principal ────────────────┐
            │                                            │
        user (account)                              guest (no account)
        argon2id password                           magic-link session
        member of N weddings via wedding_members    bound to exactly 1 guests row → 1 wedding
        role: newlywed | planner                    role: guest
```

- A **`user`** authenticates with email + Argon2id password; their access to a wedding is a
  `wedding_members` row (`newlywed` or `planner`). Users can belong to many weddings.
- A **`guest`** never has an account. They arrive via `/i/<token>`, which verifies a signed,
  single-use, TTL'd magic link and creates a **guest session** in Redis bound to one `guests` row
  and therefore one wedding. Guests are **not** in `wedding_members`.
- The central authorization call `authorize({ principal, weddingId, capability })` resolves the
  principal kind and applies the matrix in `00-conventions-and-registry.md §2`.

**Invariant:** a guest session can only ever read/write data where `wedding_id` equals the wedding
of its bound `guests` row. There is no path from a guest to another wedding.

---

## 2. Tenancy: `weddings` + `wedding_members`

```ts
// features/weddings/schema/weddings.ts  (owned by 08)
export const weddings = pgTable('weddings', {
  id:            uuid('id').defaultRandom().primaryKey(),
  slug:          text('slug').notNull().unique(),          // URL identity: app.ro/<slug>
  coupleNames:   text('couple_names').notNull(),           // "Mihai & Andreea" (display)
  eventDate:     timestamp('event_date', { withTimezone: true }),  // UTC; drives reminders/countdown
  defaultLocale: localeEnum('default_locale').notNull().default('ro'),
  currency:      text('currency').notNull().default('RON'),  // the wedding's single operating currency (§6)
  status:        weddingStatusEnum('status').notNull().default('draft'),
  visibility:    text('visibility').notNull().default('unlisted'), // public | unlisted
  createdBy:     uuid('created_by').notNull().references(() => users.id),
  // Pro tier (`32-planner-crm.md`): nullable link to an agency. Registered here per §8 (it's a
  // column on the frozen core), but the column + FK (`→ organizations.id`, onDelete: set null) are
  // delivered by 32's migration so the core never hard-depends on the pro-tier schema.
  organizationId: uuid('organization_id'),
  createdAt:     timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:     timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ slugIdx: uniqueIndex('weddings_slug_idx').on(t.slug) }))

export const weddingMembers = pgTable('wedding_members', {
  id:        uuid('id').defaultRandom().primaryKey(),
  weddingId: uuid('wedding_id').notNull().references(() => weddings.id, { onDelete: 'cascade' }),
  userId:    uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role:      memberRoleEnum('role').notNull(),             // newlywed | planner
  invitedBy: uuid('invited_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uniqMember: uniqueIndex('wedding_members_unique').on(t.weddingId, t.userId),
  byWedding:  index('wedding_members_wedding_idx').on(t.weddingId),
  byUser:     index('wedding_members_user_idx').on(t.userId),
}))
```

`slug` is the public identity (`app.ro/mihai-si-andreea` or subdomain form). It is **display
routing only** — access is never inferred from it; it is always re-checked against membership /
guest session server-side.

---

## 3. The guest household & RSVP grain (THE FROZEN DECISION)

**Grain:** *the magic link addresses a **household** (`guest_groups`); the household gives one
overall response (`rsvps`); each **person** in the household (`guests`) carries their own
attendance flag and per-person choices (menu, dietary, seat).*

This satisfies the spec exactly:
- "Invitation group/family" → `guest_groups`.
- "Will you attend? / Personal message / Accommodation needed? / Transportation needed?" →
  household-level on `rsvps`.
- "Number of attendees / Adult count / Children count" → **derived** by counting `guests` where
  `is_attending = true`, bucketed by `age_band`.
- "Menu choice / Dietary restrictions" → per-person on `guests`.
- "Table" → per-person `guests.table_id` (seating, `20`).

```ts
// features/guests/schema/guest-groups.ts  (owned by 15)
export const guestGroups = pgTable('guest_groups', {
  id:                uuid('id').defaultRandom().primaryKey(),
  weddingId:         uuid('wedding_id').notNull().references(() => weddings.id, { onDelete: 'cascade' }),
  label:             text('label').notNull(),               // "Familia Popescu", "Ana & George"
  primaryContactName:  text('primary_contact_name'),
  primaryContactPhone: text('primary_contact_phone'),
  primaryContactEmail: text('primary_contact_email'),
  invitationCode:    text('invitation_code').notNull(),     // the magic-link target for this household
  invitedHeadcount:  integer('invited_headcount'),          // how many seats the couple offered
  notes:             text('notes'),
  createdAt:         timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:         timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byWedding:  index('guest_groups_wedding_idx').on(t.weddingId),
  uniqCode:   uniqueIndex('guest_groups_code_idx').on(t.weddingId, t.invitationCode),
}))

// features/guests/schema/guests.ts  (owned by 15)
export const guests = pgTable('guests', {
  id:              uuid('id').defaultRandom().primaryKey(),
  weddingId:       uuid('wedding_id').notNull().references(() => weddings.id, { onDelete: 'cascade' }),
  guestGroupId:    uuid('guest_group_id').notNull().references(() => guestGroups.id, { onDelete: 'cascade' }),
  firstName:       text('first_name').notNull(),
  lastName:        text('last_name').notNull(),
  phone:           text('phone'),
  email:           text('email'),
  ageBand:         ageBandEnum('age_band').notNull().default('adult'),  // adult | child
  isPrimaryContact: boolean('is_primary_contact').notNull().default(false),
  isAttending:     boolean('is_attending'),                 // NULL until the household responds
  tableId:         uuid('table_id').references(() => tables.id, { onDelete: 'set null' }),  // seating (20)
  seatNumber:      integer('seat_number'),
  menuId:          uuid('menu_id').references(() => menus.id, { onDelete: 'set null' }),     // menu (17)
  dietary:         text('dietary'),
  notes:           text('notes'),
  createdAt:       timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:       timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byWedding: index('guests_wedding_idx').on(t.weddingId),
  byGroup:   index('guests_group_idx').on(t.guestGroupId),
  byTable:   index('guests_table_idx').on(t.tableId),
  byMenu:    index('guests_menu_idx').on(t.menuId),
}))

// features/rsvp/schema/rsvps.ts  (owned by 16)
export const rsvps = pgTable('rsvps', {
  id:                uuid('id').defaultRandom().primaryKey(),
  weddingId:         uuid('wedding_id').notNull().references(() => weddings.id, { onDelete: 'cascade' }),
  guestGroupId:      uuid('guest_group_id').notNull().references(() => guestGroups.id, { onDelete: 'cascade' }),
  status:            rsvpStatusEnum('status').notNull().default('pending'), // pending|confirmed|declined
  respondedAt:       timestamp('responded_at', { withTimezone: true }),
  message:           text('message'),                       // "Personal message" to the couple
  needsAccommodation: boolean('needs_accommodation').notNull().default(false),
  needsTransport:    boolean('needs_transport').notNull().default(false),
  source:            text('source').notNull().default('magic_link'),  // magic_link | manual
  createdAt:         timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt:         timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byWedding:  index('rsvps_wedding_idx').on(t.weddingId),
  uniqGroup:  uniqueIndex('rsvps_group_idx').on(t.guestGroupId),  // exactly one response per household
  byStatus:   index('rsvps_status_idx').on(t.weddingId, t.status),
}))
```

### Relationship diagram
```
weddings 1───* wedding_members *───1 users
   │
   1
   │*
guest_groups 1───* guests
   │1               │
   │                ├──? tables       (seating, 20)
   │1               ├──? menus        (menu, 17)
   │                └── age_band, is_attending, dietary
   *
rsvps (one per guest_group)
   │
room_assignments ──? (accommodation, 22; default at group level, per-guest override)
```

---

## 4. RSVP state machine (canonical)

`rsvps.status` transitions — the only legal moves:

```
            ┌────────────── (couple edits / re-opens) ──────────────┐
            ▼                                                        │
        pending ──household confirms──▶ confirmed ──household edits──┘
            │                              │
            └──household declines──▶ declined ◀──household changes mind──┘
```

- New `guest_groups` start with an implicit `pending` (a `rsvps` row is created lazily on first
  response, or eagerly at invite time — owning file `16` picks; default: created at invite time so
  "pending" is countable).
- **confirmed** requires ≥1 `guests` row in the group with `is_attending = true`.
- **declined** sets every group member's `is_attending = false`.
- Re-opening (couple-initiated) returns to `pending` and clears `responded_at`.
- Every transition emits `rsvp.submitted` (first response) or `rsvp.updated` (subsequent), which
  invalidates the rsvp/menu/analytics caches and refreshes predictions.

**Invariant:** `is_attending` for a guest is only meaningful when their group's `rsvps.status =
confirmed`. When `declined` → all false; when `pending` → all NULL.

---

## 5. Derived metrics — compute these IDENTICALLY everywhere

RSVP dashboard (`16`), analytics (`29`), menu summary (`17`), and attendance prediction (`31`) must
all use these definitions. **Do not re-invent counts per feature.** Put them in one shared,
unit-tested module: `features/rsvp/domain/tally.ts` (pure functions).

| Metric | Definition |
|---|---|
| `invitedGroups` | count of `guest_groups` in the wedding |
| `invitedGuests` | count of `guests` in the wedding |
| `confirmedGroups` | `guest_groups` whose `rsvps.status = 'confirmed'` |
| `declinedGroups` | `rsvps.status = 'declined'` |
| `pendingGroups` | `rsvps.status = 'pending'` (or no `rsvps` row) |
| `attendingGuests` | `guests` where `is_attending = true` |
| `adultCount` | `attendingGuests` where `age_band = 'adult'` |
| `childCount` | `attendingGuests` where `age_band = 'child'` |
| `attendeeCount` | `adultCount + childCount` |
| `responseRate` | `(confirmedGroups + declinedGroups) / invitedGroups` |
| `attendanceRate` | `attendingGuests / invitedGuests` |
| `mealCounts[menuId]` | count of `attendingGuests` grouped by `menu_id` (NULL = "unassigned") |
| `accommodationRequests` | `guest_groups` whose `rsvps.needs_accommodation = true` |

These are **point-in-time facts from Postgres**; cache them in Redis with the keys in
`00 §5`, and invalidate on `rsvp.submitted` / `rsvp.updated` / `guest.*` / `menu.*`.
Attendance *prediction* (`31`) is a separate, AI-derived estimate — never confuse predicted vs
actual; they have different tables and different cache keys.

---

## 6. Money & time (applies to every table)

- **Money:** integer **minor units** (`bani`/cents) in `*_minor` columns, always paired with a
  `currency` (ISO-4217, default `RON`). Never floats. All arithmetic in minor units; format only at
  render via the i18n money formatter (`11`).
- **One currency per wedding (MVP — canonical rule).** A wedding operates in a **single** currency,
  `weddings.currency` (default `RON`). **Every** `*_minor` amount anywhere in that wedding — vendor
  contracts/payments (`21`), budget (`24`), registry items/contributions (`27`), CRM revenue (`32`) —
  MUST be in `weddings.currency`. Per-row `currency` columns exist only to carry that value forward and
  **must equal `weddings.currency`** (validate in mutations). Therefore **no feature ever sums across
  differing currencies**; any "group by currency" logic is a forward-compatibility guard that yields a
  single group in MVP. True multi-currency (mixed-currency weddings, agency rollups across currencies)
  needs FX conversion and is **deferred** — see each money feature's "out of scope".
- **Time:** `timestamptz`, stored UTC. `event_date`, reminder offsets, countdowns, check-in/out all
  compute in UTC; the UI localizes to the wedding/user locale and the venue's local day where it
  matters (e.g. "60 days before" is computed from `event_date` in the wedding's timezone — store the
  wedding timezone if day-boundary precision is needed; MVP may assume `Europe/Bucharest`).

---

## 7. Soft rules & invariants checklist (enforce in mutations + tests)

- [ ] Every tenant table has `wedding_id` + an index on it; every query filters by it.
- [ ] `guests.guest_group_id` and `rsvps.guest_group_id` always point to a group in the **same**
      `wedding_id` (enforce in mutation; FK can't cross-check tenancy alone).
- [ ] Exactly one `rsvps` row per `guest_group_id` (unique index).
- [ ] A `guests.table_id` / `menu_id` must reference a `tables` / `menus` row in the same wedding
      (validate in mutation).
- [ ] Seating capacity: `count(guests where table_id = X) ≤ tables.capacity` (validated in `20`).
- [ ] `is_attending` semantics follow §4 exactly.
- [ ] Deleting a `guest_group` cascades to its `guests` and `rsvps` (FK `onDelete: cascade`).
- [ ] A guest session can only resolve to its own group's data (§1 invariant).

---

## 8. What this file deliberately does NOT define

Columns for vendors, accommodation, gallery, timeline, budget, registry, messaging, AI, CRM,
analytics, and venues live in their **owning** feature files (see the table registry in `00`). This
file freezes only the entities that multiple features must agree on. If a feature needs a new column
on a **shared** table here (`weddings`, `guests`, `guest_groups`, `rsvps`, `wedding_members`), it
adds it **here** with a migration note, not in the feature file.
