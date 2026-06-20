// Minimal className joiner (truthy classes). Avoids pulling clsx for one helper (bundle discipline).
export const cn = (...classes: (string | false | null | undefined)[]): string =>
  classes.filter(Boolean).join(' ')
