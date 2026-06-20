import 'server-only'
import { Redis } from 'ioredis'
import { serverEnv } from '@/lib/env'

// BullMQ requires its own connection with maxRetriesPerRequest: null (blocking ops).
// NEVER share this with the cache connection (04). lazyConnect so `next build` / importing the
// queue module never opens a socket until a job is actually enqueued/consumed.
export const createBullConnection = (): Redis =>
  new Redis(serverEnv.REDIS_URL, {
    maxRetriesPerRequest: null,
    lazyConnect: true,
  })
