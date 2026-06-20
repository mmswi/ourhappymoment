import 'server-only'
import type { JobsOptions } from 'bullmq'
import type { ZodType } from 'zod'
import { type JobHandler, registerJob } from '@/lib/queue/job-registry'
import { enqueue, type QueueName } from '@/lib/queue/queues'

type DefineJobInput<T> = {
  queue: QueueName
  name: string
  schema: ZodType<T>
  handler: JobHandler<T>
}

// Define a background job once: registers the worker-side handler AND returns a typed enqueue
// helper for the web side. The payload type flows from the schema, so callers can't mis-shape it.
export const defineJob = <T>({ queue, name, schema, handler }: DefineJobInput<T>) => {
  registerJob({ queue, name, schema, handler })
  return {
    name,
    enqueue: (payload: T, opts?: JobsOptions): Promise<void> => enqueue(queue, name, payload, opts),
  }
}
