import 'server-only'
import { sendMessageJob } from '@/features/messaging/jobs/send-message'
import type { SendMessageInput } from '@/features/messaging/validation'

// The send primitive 19/26 call. Deterministic jobId from the idempotency key so a re-enqueue
// can't create a second job (the DB unique row is the ultimate guard).
export const enqueueSend = async (input: SendMessageInput): Promise<void> => {
  await sendMessageJob.enqueue(input, { jobId: `send:${input.idempotencyKey}` })
}
