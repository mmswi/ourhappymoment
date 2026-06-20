// Pure honeymoon-fund progress (27). Clamped 0–100; guards null/zero target. Integer minor units.
export const progressPercent = (receivedMinor: number, targetMinor: number | null): number => {
  if (!targetMinor || targetMinor <= 0) return 0
  const pct = Math.round((receivedMinor / targetMinor) * 100)
  return Math.max(0, Math.min(100, pct))
}

// honeymoon_fund requires a positive target; gift may carry a url; cash needs neither.
export const isValidItemShape = (kind: string, targetMinor: number | null): boolean => {
  if (kind === 'honeymoon_fund') return targetMinor !== null && targetMinor > 0
  return true
}
