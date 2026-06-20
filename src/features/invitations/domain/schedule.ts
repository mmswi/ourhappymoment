// Pure reminder time math (19 §scheduling). Compute fire times from event_date − offset_days;
// guard past dates. Deterministic jobId so re-saving rules can't double-schedule.

export const computeFireDate = (eventDate: Date, offsetDays: number): Date =>
  new Date(eventDate.getTime() - offsetDays * 24 * 3600 * 1000)

// Only schedule reminders that fire in the future (relative to `now`). Past offsets are skipped.
export const computeDelayMs = (eventDate: Date, offsetDays: number, now: Date): number | null => {
  const fireAt = computeFireDate(eventDate, offsetDays)
  const delay = fireAt.getTime() - now.getTime()
  return delay > 0 ? delay : null
}

// Stable id: re-deriving the same rule + fire date yields the same job (idempotent scheduling).
export const reminderJobId = (weddingId: string, ruleId: string, fireDate: Date): string =>
  `reminder:${weddingId}:${ruleId}:${fireDate.toISOString().slice(0, 10)}`

export const DEFAULT_REMINDER_OFFSETS = [60, 30, 14, 7] as const
