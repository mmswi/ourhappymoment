import 'server-only'
import { eq } from 'drizzle-orm'
import {
  computeDelayMs,
  computeFireDate,
  reminderJobId,
} from '@/features/invitations/domain/schedule'
import { reminderRules } from '@/features/invitations/schema/reminder-rules'
import { weddings } from '@/features/weddings/schema/weddings'
import { db } from '@/lib/db/client'
import { emit } from '@/lib/events/emit'
import { enqueue } from '@/lib/queue/queues'

// Enqueue delayed reminder.due jobs from event_date − offset_days, with deterministic jobIds so
// re-saving rules can't double-schedule (BullMQ dedupes by jobId). Past offsets are skipped.
export const scheduleReminders = async (weddingId: string): Promise<void> => {
  const [wedding] = await db
    .select({ eventDate: weddings.eventDate })
    .from(weddings)
    .where(eq(weddings.id, weddingId))
    .limit(1)
  if (!wedding?.eventDate) return
  const eventDate = wedding.eventDate
  const now = new Date()

  const rules = await db.select().from(reminderRules).where(eq(reminderRules.weddingId, weddingId))

  for (const rule of rules) {
    if (!rule.isEnabled) continue
    let delay: number | null = null
    let fireDate: Date | null = null
    if (rule.offsetDays !== null) {
      delay = computeDelayMs(eventDate, rule.offsetDays, now)
      fireDate = computeFireDate(eventDate, rule.offsetDays)
    } else if (rule.absoluteAt !== null) {
      const ms = rule.absoluteAt.getTime() - now.getTime()
      delay = ms > 0 ? ms : null
      fireDate = rule.absoluteAt
    }
    if (delay === null || fireDate === null) continue

    const jobId = reminderJobId(weddingId, rule.id, fireDate)
    // Enqueue the reminder.due event directly on the events queue with a delay + dedupe jobId.
    await enqueue('events', 'reminder.due', { weddingId, ruleId: rule.id }, { delay, jobId })
    await emit('reminder.scheduled', { weddingId, ruleId: rule.id })
  }
}
