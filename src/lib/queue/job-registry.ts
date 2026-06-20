import type { ZodType } from 'zod'
import type { QueueName } from '@/lib/queue/queues'

// Pure registry (no server-only) so the worker and tests can read it. Feature job modules register
// here via defineJob; the worker looks up (queue, jobName) → schema + handler.
export type JobHandler<T> = (payload: T) => Promise<void>

export type RegisteredJob = {
  queue: QueueName
  name: string
  schema: ZodType
  handler: JobHandler<unknown>
}

const registry = new Map<string, RegisteredJob>()
const keyOf = (queue: QueueName, name: string): string => `${queue}:${name}`

export const registerJob = <T>(job: {
  queue: QueueName
  name: string
  schema: ZodType<T>
  handler: JobHandler<T>
}): void => {
  registry.set(keyOf(job.queue, job.name), job as unknown as RegisteredJob)
}

export const getRegisteredJob = (queue: QueueName, name: string): RegisteredJob | undefined =>
  registry.get(keyOf(queue, name))
