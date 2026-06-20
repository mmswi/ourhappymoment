import 'server-only'
import { Redis } from 'ioredis'
import { serverEnv } from '@/lib/env'

// One ioredis connection for cache / sessions / rate-limit. BullMQ gets its OWN connection (05)
// with blocking settings — never share this one with the queue.
export const redis = new Redis(serverEnv.REDIS_URL, {
  maxRetriesPerRequest: 2,
  enableReadyCheck: true,
  lazyConnect: true,
})

// Graceful shutdown hook (used on process teardown).
export const closeRedis = async () => {
  await redis.quit()
}
