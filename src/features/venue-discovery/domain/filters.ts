// Pure venue-filter helpers (28). capacityFor matches when it falls within [min, max] with
// open-ended nulls. rating is integer ×100 (no floats) — format only at render.
export const capacityMatches = (
  capacityFor: number,
  min: number | null,
  max: number | null,
): boolean => {
  const aboveMin = min === null || capacityFor >= min
  const belowMax = max === null || capacityFor <= max
  return aboveMin && belowMax
}

export const formatRating = (rating: number | null, locale: string): string => {
  if (rating === null) return '—'
  return `${new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(rating / 100)}★`
}
