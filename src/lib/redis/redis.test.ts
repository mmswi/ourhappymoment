import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { Redis } from 'ioredis'
import { z } from 'zod'
import { getOrSet, invalidate } from '@/lib/redis/cache'
import { rateLimit } from '@/lib/redis/rate-limit'

// Throwaway connection (not the server-only singleton) so the test owns its lifecycle.
const client = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6380', {
  maxRetriesPerRequest: 2,
})

const suffix = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`

beforeAll(async () => {
  await client.connect().catch(() => {}) // ioredis lazy-connects on first cmd anyway
})

afterAll(async () => {
  await client.quit()
})

describe('rate limiter', () => {
  it('allows up to the limit then rejects, reporting retryAfter', async () => {
    const input = { action: `test-rl-${suffix}`, key: 'a', limit: 3, windowSeconds: 60 }
    const r1 = await rateLimit(input, client)
    const r2 = await rateLimit(input, client)
    const r3 = await rateLimit(input, client)
    const r4 = await rateLimit(input, client)
    expect(r1.ok).toBe(true)
    expect(r2.ok).toBe(true)
    expect(r3.ok).toBe(true)
    expect(r4.ok).toBe(false)
    expect(r4.retryAfterSeconds).toBeGreaterThan(0)
    expect(r3.remaining).toBe(0)
  })

  it('never exceeds the limit under concurrency (Lua atomicity)', async () => {
    const input = { action: `test-rl-conc-${suffix}`, key: 'b', limit: 5, windowSeconds: 60 }
    const results = await Promise.all(Array.from({ length: 25 }, () => rateLimit(input, client)))
    const allowed = results.filter((r) => r.ok).length
    expect(allowed).toBe(5)
  })
})

describe('cache getOrSet + invalidate', () => {
  const schema = z.object({ value: z.number() })
  const key = `ourhappymoment:cache:test:${suffix}`

  it('computes on miss and serves from cache on hit', async () => {
    let loadCalls = 0
    const load = async () => {
      loadCalls += 1
      return { value: 42 }
    }
    const first = await getOrSet({ key, ttlSeconds: 60, schema, load }, client)
    const second = await getOrSet({ key, ttlSeconds: 60, schema, load }, client)
    expect(first.value).toBe(42)
    expect(second.value).toBe(42)
    expect(loadCalls).toBe(1) // second call served from cache
  })

  it('recomputes after invalidate', async () => {
    const invKey = `ourhappymoment:cache:test-inv:${suffix}`
    await invalidate([invKey], client) // start clean
    let loadCalls = 0
    const load = async () => {
      loadCalls += 1
      return { value: loadCalls }
    }
    const beforeInvalidate = await getOrSet({ key: invKey, ttlSeconds: 60, schema, load }, client)
    await invalidate([invKey], client)
    const afterInvalidate = await getOrSet({ key: invKey, ttlSeconds: 60, schema, load }, client)
    expect(beforeInvalidate.value).toBe(1)
    expect(afterInvalidate.value).toBe(2)
  })
})
