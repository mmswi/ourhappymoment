import 'server-only'
import type { Redis } from 'ioredis'
import { redis } from '@/lib/redis/client'
import { rateLimitKey } from '@/lib/redis/keys'

// Atomic sliding-window-log limiter. The whole check-and-record runs in one Lua script so
// concurrent requests can't overspend the limit (the read + write are not interleavable).
const SLIDING_WINDOW_SCRIPT = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]
redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
local count = redis.call('ZCARD', key)
if count < limit then
  redis.call('ZADD', key, now, member)
  redis.call('PEXPIRE', key, window)
  return {1, limit - count - 1, 0}
end
local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
local retryAfter = window
if oldest[2] then
  retryAfter = (tonumber(oldest[2]) + window) - now
end
return {0, 0, retryAfter}
`

type RateLimitInput = {
  action: string
  key: string
  limit: number
  windowSeconds: number
}

export type RateLimitResult = {
  ok: boolean
  remaining: number
  retryAfterSeconds: number
}

export const rateLimit = async (
  { action, key, limit, windowSeconds }: RateLimitInput,
  client: Redis = redis,
): Promise<RateLimitResult> => {
  const redisKey = rateLimitKey(action, key)
  const now = Date.now()
  const windowMs = windowSeconds * 1000
  const member = `${now}-${Math.random().toString(36).slice(2)}`
  const raw = (await client.eval(
    SLIDING_WINDOW_SCRIPT,
    1,
    redisKey,
    now,
    windowMs,
    limit,
    member,
  )) as [number, number, number]
  const [ok, remaining, retryAfterMs] = raw
  return {
    ok: ok === 1,
    remaining,
    retryAfterSeconds: Math.max(0, Math.ceil(retryAfterMs / 1000)),
  }
}

// Canonical presets for the rate-limited public actions (00 §5, 04 §4).
export const rateLimitPresets = {
  magicLinkIssue: { action: 'magic-link-issue', limit: 5, windowSeconds: 3600 },
  magicLinkVerify: { action: 'magic-link-verify', limit: 10, windowSeconds: 600 },
  rsvpSubmit: { action: 'rsvp-submit', limit: 20, windowSeconds: 3600 },
  uploadInit: { action: 'upload-init', limit: 60, windowSeconds: 3600 },
  aiGenerate: { action: 'ai-generate', limit: 30, windowSeconds: 3600 },
} as const

export type RateLimitPreset = keyof typeof rateLimitPresets

export const checkRateLimit = async (
  preset: RateLimitPreset,
  key: string,
  client: Redis = redis,
): Promise<RateLimitResult> => {
  return rateLimit({ ...rateLimitPresets[preset], key }, client)
}
