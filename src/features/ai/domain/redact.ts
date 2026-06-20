// Strip secrets/PII before a composed prompt is persisted or logged (13 / 30 §security). Belt-and-
// suspenders — the brief is already bounded, but a couple could paste a magic link or token in.
const PATTERNS: { re: RegExp; replacement: string }[] = [
  { re: /\/i\/[A-Za-z0-9._-]{8,}/g, replacement: '/i/[redacted]' }, // magic-link paths
  { re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, replacement: '[email]' },
  { re: /\b(?:\+?\d[\d ().-]{7,}\d)\b/g, replacement: '[phone]' },
  { re: /\b[A-Za-z0-9_-]{32,}\b/g, replacement: '[token]' }, // long opaque tokens/keys
]

export const redact = (text: string): string =>
  PATTERNS.reduce((acc, { re, replacement }) => acc.replace(re, replacement), text)
