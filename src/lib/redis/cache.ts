import 'server-only'
import type { Redis } from 'ioredis'
import type { ZodType } from 'zod'
import { redis } from '@/lib/redis/client'
import { cacheKey } from '@/lib/redis/keys'

// Read-through cache. `load` recomputes from Postgres on a miss; the JSON value is Zod-parsed on
// read so a poisoned/stale value can never crash a caller — it just falls back to recompute.
type GetOrSetInput<T> = {
  key: string
  ttlSeconds: number
  schema: ZodType<T>
  load: () => Promise<T>
}

export const getOrSet = async <T>(
  { key, ttlSeconds, schema, load }: GetOrSetInput<T>,
  client: Redis = redis,
): Promise<T> => {
  const raw = await client.get(key)
  const hasCachedValue = raw !== null
  if (hasCachedValue) {
    try {
      const parsed = schema.safeParse(JSON.parse(raw))
      if (parsed.success) return parsed.data
    } catch {
      // poisoned JSON — fall through and recompute
    }
  }
  const value = await load()
  await client.set(key, JSON.stringify(value), 'EX', ttlSeconds)
  return value
}

export const invalidate = async (keys: string[], client: Redis = redis): Promise<void> => {
  const hasKeys = keys.length > 0
  if (!hasKeys) return
  await client.del(...keys)
}

// Delete every key under a prefix via SCAN (scoped MATCH — never a full keyspace scan).
const scanKeys = async (pattern: string, client: Redis): Promise<string[]> => {
  const found: string[] = []
  let cursor = '0'
  do {
    const [next, batch] = await client.scan(cursor, 'MATCH', pattern, 'COUNT', 200)
    cursor = next
    found.push(...batch)
  } while (cursor !== '0')
  return found
}

export const invalidatePrefix = async (prefix: string, client: Redis = redis): Promise<void> => {
  const keys = await scanKeys(`${prefix}*`, client)
  await invalidate(keys, client)
}

// Domain invalidations — call these from the write paths that affect the data (00 §5).
export const invalidateRsvp = async (weddingId: string, client: Redis = redis): Promise<void> => {
  await invalidate([cacheKey.rsvpStats(weddingId), cacheKey.menuSummary(weddingId)], client)
  await invalidatePrefix(cacheKey.analytics(weddingId, ''), client)
}

export const invalidateWeddingSite = async (slug: string, client: Redis = redis): Promise<void> => {
  await invalidate([cacheKey.weddingSite(slug)], client)
}
