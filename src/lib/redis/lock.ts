import 'server-only'
import { randomBytes } from 'node:crypto'
import type { Redis } from 'ioredis'
import { redis } from '@/lib/redis/client'
import { lockKey } from '@/lib/redis/keys'

// Single-flight / idempotency lock. Acquire with SET NX EX; release only if we still own the token
// (atomic compare-and-delete in Lua) so we never delete a lock another holder re-acquired.
const RELEASE_SCRIPT = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`

type WithLockInput = {
  resource: string
  ttlSeconds: number
}

// Runs fn only if the lock is acquired. Returns { acquired: false } when another holder has it
// (caller decides whether that means "already handled" — the idempotent path).
export const withLock = async <T>(
  { resource, ttlSeconds }: WithLockInput,
  fn: () => Promise<T>,
  client: Redis = redis,
): Promise<{ acquired: true; result: T } | { acquired: false }> => {
  const key = lockKey(resource)
  const token = randomBytes(16).toString('base64url')
  const acquired = await client.set(key, token, 'EX', ttlSeconds, 'NX')
  if (acquired !== 'OK') return { acquired: false }
  try {
    const result = await fn()
    return { acquired: true, result }
  } finally {
    await client.eval(RELEASE_SCRIPT, 1, key, token)
  }
}
