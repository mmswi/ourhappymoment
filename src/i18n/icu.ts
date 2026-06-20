// Minimal, dependency-free ICU MessageFormat subset: simple interpolation {name}, and
// {arg, plural, =N {…} one {…} few {…} other {…}} / {arg, select, key {…} other {…}}.
// Plural CATEGORY comes from Intl.PluralRules (CLDR) — never hand-rolled count===1 branching.
// Supports one level of nesting inside branches (re-runs the formatter on branch text).

type Vars = Record<string, string | number | Date>

// Find the matching '}' for the '{' at index `open` (balanced).
const matchBrace = (input: string, open: number): number => {
  let depth = 0
  for (let i = open; i < input.length; i += 1) {
    const ch = input[i]
    if (ch === '{') depth += 1
    else if (ch === '}') {
      depth -= 1
      if (depth === 0) return i
    }
  }
  return -1
}

// Parse "=0 {a} one {b} other {c}" into ordered [selector, text] pairs.
const parseBranches = (body: string): { selector: string; text: string }[] => {
  const branches: { selector: string; text: string }[] = []
  let i = 0
  while (i < body.length) {
    while (i < body.length && /\s/.test(body[i] ?? '')) i += 1
    const braceStart = body.indexOf('{', i)
    if (braceStart === -1) break
    const selector = body.slice(i, braceStart).trim()
    const braceEnd = matchBrace(body, braceStart)
    if (braceEnd === -1) break
    const text = body.slice(braceStart + 1, braceEnd)
    branches.push({ selector, text })
    i = braceEnd + 1
  }
  return branches
}

const pick = (
  branches: { selector: string; text: string }[],
  match: (selector: string) => boolean,
): string => {
  const hit = branches.find((b) => match(b.selector))
  const fallback = branches.find((b) => b.selector === 'other')
  return (hit ?? fallback)?.text ?? ''
}

export const formatMessage = (message: string, vars: Vars, locale: string): string => {
  let out = ''
  let i = 0
  while (i < message.length) {
    const ch = message[i]
    if (ch !== '{') {
      out += ch
      i += 1
      continue
    }
    const end = matchBrace(message, i)
    if (end === -1) {
      out += message.slice(i)
      break
    }
    const inner = message.slice(i + 1, end)
    const parts = inner.split(',')
    const argName = (parts[0] ?? '').trim()
    const kind = (parts[1] ?? '').trim()

    if (kind === 'plural' || kind === 'select') {
      const body = inner.slice(inner.indexOf(',', inner.indexOf(',') + 1) + 1)
      const branches = parseBranches(body)
      if (kind === 'plural') {
        const value = Number(vars[argName] ?? 0)
        const category = new Intl.PluralRules(locale).select(value)
        const text = pick(branches, (s) => s === `=${value}` || s === category)
        out += formatMessage(text.replace(/#/g, String(value)), vars, locale)
      } else {
        const value = String(vars[argName] ?? '')
        const text = pick(branches, (s) => s === value)
        out += formatMessage(text, vars, locale)
      }
    } else {
      const raw = vars[argName]
      out += raw === undefined ? `{${argName}}` : String(raw)
    }
    i = end + 1
  }
  return out
}
