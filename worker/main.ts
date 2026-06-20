import { type Job, Worker } from 'bullmq'
import { loadServerEnv } from '@/lib/env-core'
import type { EventName } from '@/lib/events/registry'
import { runEventHandlers } from '@/lib/events/subscribe'
import { logger } from '@/lib/observability/logger'
import { createBullConnection } from '@/lib/queue/connection'
import { getRegisteredJob } from '@/lib/queue/job-registry'
import { QUEUE_NAMES, type QueueName } from '@/lib/queue/queues'
// Side-effect import: registers every feature's event handlers + jobs.
import './register'

// Run via: bun --conditions=react-server worker/main.ts (the condition stubs `server-only`).
const env = loadServerEnv()

// Dispatch a single job: events queue → fan out to subscribers; other queues → registered handler.
const processJob = async (queue: QueueName, job: Job): Promise<void> => {
  if (queue === 'events') {
    await runEventHandlers(job.name as EventName, job.data)
    return
  }
  const registered = getRegisteredJob(queue, job.name)
  if (!registered) {
    logger.warn('worker.no_handler', { queue, job: job.name })
    return
  }
  const parsed = registered.schema.safeParse(job.data)
  if (!parsed.success) {
    // Fail fast to the failed set — never trust the enqueuer blindly.
    logger.error('worker.invalid_payload', { queue, job: job.name, issues: parsed.error.issues })
    throw new Error(`invalid payload for ${queue}:${job.name}`)
  }
  await registered.handler(parsed.data)
}

const buildWorker = (queue: QueueName): Worker => {
  const worker = new Worker(
    queue,
    async (job) => {
      const startedAt = Date.now()
      logger.info('job.start', { queue, job: job.name, id: job.id })
      try {
        await processJob(queue, job)
        logger.info('job.success', { queue, job: job.name, id: job.id, ms: Date.now() - startedAt })
      } catch (error) {
        // Log with context, then rethrow so BullMQ applies retry/backoff. One job's failure
        // never cascades — workers and handlers are isolated.
        logger.error('job.fail', {
          queue,
          job: job.name,
          id: job.id,
          ms: Date.now() - startedAt,
          error: String(error),
        })
        throw error
      }
    },
    { connection: createBullConnection(), concurrency: env.WORKER_CONCURRENCY },
  )
  worker.on('error', (error) => logger.error('worker.error', { queue, error: String(error) }))
  return worker
}

const workers = QUEUE_NAMES.map(buildWorker)

let isShuttingDown = false
const shutdown = async (signal: string): Promise<void> => {
  if (isShuttingDown) return
  isShuttingDown = true
  logger.info('worker.shutdown', { signal })
  // Stop accepting, finish in-flight, close connections.
  await Promise.allSettled(workers.map((worker) => worker.close()))
  process.exit(0)
}

process.on('SIGTERM', () => void shutdown('SIGTERM'))
process.on('SIGINT', () => void shutdown('SIGINT'))

logger.info('worker.ready', { env: env.NODE_ENV, queues: QUEUE_NAMES.length })
