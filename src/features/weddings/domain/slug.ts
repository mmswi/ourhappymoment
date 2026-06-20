// URL-safe slug from couple names. Romanian-aware: "&" → "si"; diacritics folded
// (ă/â/î via NFKD, ș/ț explicitly since they have no canonical decomposition). Display routing
// only (01 §2) — never an access grant. Uniqueness is enforced by the DB index (see mutations).

const ROMANIAN_COMMA_LETTERS: Record<string, string> = {
  ș: 's',
  Ș: 's',
  ş: 's',
  Ş: 's',
  ț: 't',
  Ț: 't',
  ţ: 't',
  Ţ: 't',
}

export const slugify = (input: string): string => {
  const base = input
    .replace(/&/g, ' si ')
    .replace(/[șȘşŞțȚţŢ]/g, (char) => ROMANIAN_COMMA_LETTERS[char] ?? char)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '') // strip combining diacritics (breve/circumflex)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return base.length > 0 ? base : 'wedding'
}

// Append a numeric suffix to disambiguate a taken slug ("mihai-si-andreea" → "mihai-si-andreea-2").
export const withSuffix = (base: string, n: number): string => (n <= 1 ? base : `${base}-${n}`)
