# 12 — Design system & accessibility baseline

> Goal: the Tailwind design tokens, the small set of shared, domain-agnostic UI primitives in
> `src/components`, and the WCAG 2.1 AA baseline that **every feature UI inherits for free** —
> so feature files compose primitives and consume tokens instead of re-deriving styling or a11y.

## Status & dependencies
- Phase 1 (foundation). Depends on: `02-scaffolding-and-tooling.md` (Next.js, `next/font`, Tailwind
  wired), `11-i18n.md` (active locale → `lang`, localized enum/date/number formatting).
- Blocks: **every feature UI** (14–32). The table planner (`20`) leans on the focus/keyboard
  contracts here; the public site (`18`) leans on the RSC-first/perf posture.
- Decisions gating this file: **Styling = Tailwind (D1, locked).** Open: concrete display/body
  **typeface** (pick before first UI; token roles defined here so a swap is one config change),
  and whether to ship dark surfaces at launch (semantic tokens make it a later flip — see below).

## Golden rules in focus
- **Server Components by default;** push `'use client'` as far leafward as possible (most primitives
  render as server HTML; only genuine interactivity is a client leaf).
- **No magic numbers.** Components consume **named tokens** for color/spacing/type/radius/shadow/
  z-index; raw hex/px in a component is a review failure.
- **Semantic HTML first; ARIA only to fill genuine gaps.** Keyboard-operable everywhere; errors
  announced (`aria-live`), never color-only; AA contrast; honor `prefers-reduced-motion`.
- **Named arrow exports, kebab-case files exporting a PascalCase component, positive booleans.**

---

## What to build

### 1. Design tokens (`tailwind.config.ts` + CSS variables)
Tokens are **semantic, not literal**: components reference `bg-surface` / `text-muted` /
`shadow-overlay`, never `gray-200`. Raw palettes (a neutral scale + one wedding-appropriate accent)
exist only to *define* the semantic tokens. Semantic tokens map to **CSS custom properties** in
`globals.css`, so a `[data-theme="dark"]` override is a later flip with zero component changes —
ship light now, leave the dark variable block stubbed.

```ts
// tailwind.config.ts — illustrative SHAPE, not final values
export const theme = {
  extend: {
    colors: {
      surface:    'rgb(var(--color-surface) / <alpha-value>)',     // page/card backgrounds
      'surface-muted': 'rgb(var(--color-surface-muted) / <alpha-value>)',
      foreground: 'rgb(var(--color-foreground) / <alpha-value>)',  // body text (AA on surface)
      muted:      'rgb(var(--color-muted) / <alpha-value>)',       // secondary text (AA verified)
      accent:     'rgb(var(--color-accent) / <alpha-value>)',      // primary action
      'accent-foreground': 'rgb(var(--color-accent-foreground) / <alpha-value>)',
      success:    'rgb(var(--color-success) / <alpha-value>)',     // confirmed  (paired w/ icon+text)
      warning:    'rgb(var(--color-warning) / <alpha-value>)',     // pending
      danger:     'rgb(var(--color-danger) / <alpha-value>)',      // declined / errors
      border:     'rgb(var(--color-border) / <alpha-value>)',
      ring:       'rgb(var(--color-ring) / <alpha-value>)',        // visible focus ring
    },
    spacing:      { /* 4px base scale: xs sm md lg xl 2xl … — the ONLY allowed gaps/padding */ },
    borderRadius: { sm: '…', md: '…', lg: '…', pill: '9999px' },
    boxShadow:    { card: '…', overlay: '…', popover: '…' },       // elevation, not arbitrary
    zIndex:       { base: '0', dropdown: '10', sticky: '20', drawer: '30',
                    overlay: '40', modal: '50', toast: '60' },     // one ladder, no ad-hoc z values
    fontFamily:   { display: ['var(--font-display)', 'serif'],     // headings / hero
                    body:    ['var(--font-body)', 'system-ui', 'sans-serif'] },
    fontSize:     { /* type scale: xs sm base lg xl 2xl 3xl with paired line-heights */ },
  },
}
```

- **Fonts as roles, self-hosted via `next/font`** (`lib/fonts.ts`): a `display` role (headings,
  countdown) and a `body` role, exposed as the `--font-display` / `--font-body` variables above.
  The concrete typeface is a pending decision — choosing it touches one file, not components.
- **Contrast is a token property:** every `text-*` on its intended `bg-*` must pass **AA** (4.5:1
  body, 3:1 large/UI) — record the verified pairs next to the tokens; status colors are never the
  *only* signal (see StatusPill).
- **One spacing/radius/shadow/z-index ladder.** A component needing a value not on a ladder is a
  signal to extend the token set deliberately, not to inline a number.

### 2. Shared primitives (`src/components/<name>.tsx`)
Domain-agnostic only (no `weddingId`, no feature data). **Server HTML by default**; the few
interactive ones isolate a small `'use client'` leaf. Each documents its **keyboard + ARIA
contract** in a header comment; feature code composes them and inherits the contract.

| Primitive | Rendering | Keyboard + ARIA contract |
|---|---|---|
| `Button` | server | Native `<button>`; `type` explicit; disabled vs `aria-disabled` (busy) distinct; focus ring from `ring` token; never color-only state. |
| `Link` | server | Wraps `next/link` → real `<a>`; external gets `rel`; current nav item exposes `aria-current`. |
| `Input` `Textarea` `Select` | server | Native control; **no built-in label** — always rendered *through* `Field`; forwards `aria-invalid`/`aria-describedby`. |
| `Field` | server | Composes `<label htmlFor>` + control + optional hint/error; wires `aria-describedby` → hint+error ids and `aria-invalid` when an error string is present. **Displays an already-validated error string; owns no validation.** |
| `Checkbox` `Radio` `RadioGroup` | server | Native inputs; `RadioGroup` = `role="radiogroup"` + arrow-key roving selection; each has a real label. |
| `Fieldset` | server | `<fieldset>`+`<legend>` for grouped controls (e.g. per-person RSVP, menu choice). |
| `Dialog` / `Modal` | **client leaf** | Built on the shared `Overlay` trap (below): `role="dialog"` `aria-modal`, labelled by title; **focus trapped, restored to opener on close, Escape closes**, background inert. |
| `Drawer` | **client leaf** | Same `Overlay` trap primitive; side sheet; identical focus/Escape semantics. |
| `Overlay` (internal) | client | The single focus-trap + scrim + scroll-lock primitive that `Dialog` and `Drawer` both consume — trap logic written once. |
| `Toast` + `LiveRegion` | **client leaf** | `LiveRegion` = one `aria-live` singleton in the root layout (polite default, assertive for errors); `Toast` feeds messages into it; not used for critical confirmations alone. |
| `Table` | server | Semantic `<table>`/`<caption>`/`<th scope>`; sortable headers expose `aria-sort`; pairs with `Pagination`. |
| `Badge` / `StatusPill` | server | Status conveyed by **icon + text** (never color alone); renders the **localized enum label** (`00 §7`, e.g. `rsvp_status`); color is decoration on top. |
| `Card` | server | Sectioning wrapper (`card` shadow token); heading-led; no interactivity of its own. |
| `Tabs` | **client leaf** | `role="tablist"`/`tab`/`tabpanel`; **roving `tabindex` + arrow-key** movement; selected tab `aria-selected`; panel labelled by its tab. |
| `Countdown` | **client leaf** | Honors `prefers-reduced-motion` (no animated flips when reduced). **NOT `aria-live`** (would spam SR every tick); render a **static accessible text alternative** (“42 days until the wedding”) that updates coarsely. |
| `Skeleton` / `Spinner` | server / client | Suspense fallbacks; container marked `aria-busy="true"` with an SR-only loading label; purely decorative shimmer is `aria-hidden`. |
| `EmptyState` | server | Heading + description + optional action; meaningful empty-list messaging (not a blank region). |
| `Pagination` | server | `<nav aria-label>`; current page `aria-current="page"`; prev/next are real links/buttons with labels. |
| `Icon` | server | Inline SVG; decorative → `aria-hidden`; meaningful → `role="img"` + accessible name. |
| `VisuallyHidden` | server | SR-only text utility (labels, status words behind icons). |

> **Table planner (`20`) hook:** the seating planner's full keyboard path (select guest → choose
> table → announce move) is built from `Button` + roving-focus list semantics + the `LiveRegion`
> announcer here. Drag-drop is the enhancement; these primitives are the accessible baseline path.

```tsx
// src/components/field.tsx — the one load-bearing example: label + control + a11y wiring.
// Stays a SERVER component: pure rendering, no hooks → the render-prop crosses no client boundary.
import { type ReactNode } from 'react'

type FieldProps = {
  id: string                // stable, caller-supplied (e.g. the field name) — no useId, so server-safe
  label: string
  children: (ariaProps: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode
  hint?: string
  error?: string            // already-localized message from the feature's action result
  isRequired?: boolean
}

export const Field = ({ id, label, children, hint, error, isRequired = false }: FieldProps) => {
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const hasError = Boolean(error)
  const describedBy = [hint ? hintId : null, hasError ? errorId : null].filter(Boolean).join(' ') || undefined

  return (
    <div className="flex flex-col gap-sm">
      <label htmlFor={id} className="text-foreground">
        {label}{isRequired ? <span aria-hidden="true"> *</span> : null}
      </label>
      {children({ id, 'aria-describedby': describedBy, ...(hasError ? { 'aria-invalid': true } : {}) })}
      {hint ? <p id={hintId} className="text-muted">{hint}</p> : null}
      {hasError ? <p id={errorId} role="alert" className="text-danger">{error}</p> : null}
    </div>
  )
}
```

---

## Accessibility baseline (WCAG 2.1 AA — inherited by every feature)
These are reusable rules, applied by composing the primitives above; feature files name only their
*specific* obligations and rely on this baseline for the rest.

- **Semantic HTML first.** Landmarks (`header`/`nav`/`main`/`footer`), one `<h1>` per page, ordered
  headings, real `<button>`/`<a>`/`<label>`/`<table>`. ARIA only where no element fits.
- **Keyboard operable everywhere.** Every interactive primitive is reachable and operable by keyboard
  with a logical tab order; composite widgets (`Tabs`, `RadioGroup`, the planner list) use
  **roving tabindex + arrow keys**; no keyboard trap except an intentional modal trap.
- **Visible focus** on every focusable element via the `ring` token — never `outline:none` without a
  replacement.
- **Focus management:** `Dialog`/`Drawer` trap focus and **restore to the opener** on close; after a
  magic-link entry or RSVP submit, move focus to the result heading/region; route changes move focus
  to `<main>`/`<h1>`.
- **Errors announced, not color-only:** validation errors render text, are tied to their control via
  `aria-describedby`, set `aria-invalid`, and are announced (`role="alert"` / the assertive
  `LiveRegion`). Status (confirmed/declined/pending) always carries **text + icon**, not just color.
- **Contrast:** all token text/background pairs meet AA (verified next to the tokens).
- **Motion:** `prefers-reduced-motion` is honored by hero media, the `Countdown`, and feed/toast
  animation — reduced means no non-essential motion.
- **Language & translation-safety (ties to `11`):** the active locale sets `lang` on `<html>` (and
  on any inline-other-language span); **no concatenated sentence fragments** and no fixed-width text
  boxes — layouts must survive longer ro/de strings. All user-facing strings come from the catalog,
  never hard-coded in a primitive.
- **Test gate:** a UI is not done until it's been driven **keyboard-only and with a screen reader**
  (part of `README §6` a11y).

---

## Performance posture
- **RSC-first:** primitives ship as server HTML wherever possible; only `Dialog`/`Drawer`/`Toast`/
  `Tabs`/`Countdown` + live-validation leaves are `'use client'`. Keep client boundaries small and
  leafward so feature pages stay mostly server-rendered.
- **Lazy-load heavy client widgets** with `next/dynamic` (the seating planner canvas, any rich
  editor, charts) — never in the initial bundle of a page that doesn't show them.
- **`next/image` for all media** (hero, gallery, registry, venue thumbnails): responsive sizes,
  lazy below the fold. Self-host fonts via `next/font` (no layout shift, no third-party fetch).
- **Bundle discipline:** named imports only (no barrels — `00 §1.4`), no whole-library pulls for one
  helper, icons imported individually. The public guest site (`18`) is budgeted near-static for
  mobile-at-the-venue.

---

## How a feature uses this (illustrative)
A feature **composes primitives, consumes tokens, inherits a11y** — it adds domain logic, not
styling or accessibility scaffolding:

```tsx
// features/rsvp/components/rsvp-form.tsx — server-rendered shell, primitives do the a11y work.
import { Field } from '@/components/field'
import { Input } from '@/components/input'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/button'
// const { error } = await submitRsvp(...)  ← localized error from the action result

export const RsvpForm = ({ status, nameError }: { status: RsvpStatus; nameError?: string }) => (
  <form className="flex flex-col gap-md">          {/* gap = spacing token, no magic px */}
    <StatusPill status={status} />                  {/* text + icon + localized label, not color */}
    <Field id="fullName" label={t('rsvp.fullName')} error={nameError} isRequired>
      {(aria) => <Input name="fullName" {...aria} />}   {/* aria-invalid + aria-describedby auto */}
    </Field>
    <Button type="submit">{t('rsvp.submit')}</Button>
  </form>
)
```
The form gets focus-visible, error announcement, AA contrast, and translation-safe layout **for
free**; RSVP only owns the validation, the action, and the strings.

---

## Testing
- **Primitive a11y unit tests** (jsdom + Testing Library + jest-axe or equivalent): `Field` wires
  `aria-describedby`/`aria-invalid` correctly; `Dialog`/`Drawer` trap and restore focus and close on
  Escape; `Tabs`/`RadioGroup` move with arrow keys; `Countdown` exposes static text and respects
  reduced-motion; `StatusPill` renders text+icon (no color-only) with the localized label;
  `Pagination` sets `aria-current`.
- **Token guards:** a lint/test that fails on raw hex or bare px in `src/components` (enforce
  “no magic numbers”); axe has zero violations on a representative composed form.
- Skip exhaustive snapshot tests of trivial markup; prioritize the a11y contracts.

## Implementation steps
1. Wire Tailwind + the semantic token layer: raw palette → CSS variables in `globals.css` →
   `tailwind.config.ts` semantic tokens (color/spacing/type/radius/shadow/z-index); stub the dark
   variable block. Verify AA pairs.
2. `lib/fonts.ts` — `next/font` self-hosted `display` + `body` roles → `--font-*` variables.
3. Build the static/server primitives first: `Button`, `Link`, `Input`/`Textarea`/`Select`,
   `Field`, `Checkbox`/`Radio`/`RadioGroup`/`Fieldset`, `Card`, `Badge`/`StatusPill`, `Table`,
   `EmptyState`, `Pagination`, `Icon`, `VisuallyHidden`, `Skeleton`.
4. Build the client leaves: shared `Overlay` (focus-trap/scrim/scroll-lock) → `Dialog` + `Drawer`;
   `LiveRegion` singleton (mount in root layout) + `Toast`; `Tabs`; `Spinner`; `Countdown`.
5. Add the a11y unit tests + the no-magic-numbers token guard.
6. Document each primitive's keyboard+ARIA contract in its header comment so feature authors compose
   it correctly without re-reading this file.

## Definition of done
- Inherits `README §6`. Plus, specific to this file:
  - Zero magic numbers in `src/components` — every value is a token (guarded by lint/test).
  - Every primitive ships with a documented keyboard + ARIA contract and passes its a11y unit test.
  - All token text/background pairs meet **AA** contrast (recorded).
  - `prefers-reduced-motion` honored by `Countdown` and any animated primitive.
  - Server-default / client-leafward respected: only the listed leaves are `'use client'`.
  - The singleton `LiveRegion` and the shared `Overlay` focus-trap exist and are reused (no
    duplicated trap logic per modal).

## Out of scope / future
- Feature-specific UI lives in each feature file (e.g. the seating canvas in `20`, the website
  editor in `18`) — only the *primitives and tokens* they build on are here.
- A full dark theme, theming per-wedding/brand, and a Storybook/visual-regression harness are
  deferred; the semantic-token + CSS-variable structure is laid so they slot in later
  (see `33-future-backlog.md`).
