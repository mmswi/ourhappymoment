import 'server-only'
import { type JobsOptions, Queue } from 'bullmq'
import { createBullConnection } from '@/lib/queue/connection'

// Canonical queues (00 §5). Job name + payload are queue-specific; the events queue carries
// domain-event fan-out (job name = event name).
export const QUEUE_NAMES = [
  'events',
  'messaging',
  'media',
  'ai',
  'analytics',
  'maintenance',
] as const

export type QueueName = (typeof QUEUE_NAMES)[number]

const defaultJobOptions: JobsOptions = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 2000 },
  removeOnComplete: { count: 1000 }, // bounded history
  removeOnFail: { count: 5000 }, // keep failures for inspection, bounded
}

// One shared producer connection (web side). Workers create their own (worker/main.ts).
const producerConnection = createBullConnection()

const buildQueue = (name: QueueName): Queue =>
  new Queue(name, { connection: producerConnection, defaultJobOptions })

export const queues: Record<QueueName, Queue> = {
  events: buildQueue('events'),
  messaging: buildQueue('messaging'),
  media: buildQueue('media'),
  ai: buildQueue('ai'),
  analytics: buildQueue('analytics'),
  maintenance: buildQueue('maintenance'),
}

// The single enqueue API the web side uses. Slow/external work is ALWAYS enqueued, never inline.
export const enqueue = async (
  queue: QueueName,
  jobName: string,
  payload: unknown,
  opts?: JobsOptions,
): Promise<void> => {
  await queues[queue].add(jobName, payload, opts)
}
