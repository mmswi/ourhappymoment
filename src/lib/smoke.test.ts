import { describe, expect, it } from 'bun:test'
import { loadServerEnv } from '@/lib/env-core'
import { sum } from '@/lib/smoke'

describe('tooling smoke test', () => {
  it('resolves the @/ path alias from a test file', () => {
    expect(sum(2, 3)).toBe(5)
  })
})

const completeEnv = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  SESSION_SECRET: 'x'.repeat(32),
  NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
} as unknown as NodeJS.ProcessEnv

describe('env validation', () => {
  it('parses a complete env fixture cleanly', () => {
    const env = loadServerEnv(completeEnv)
    expect(env.DATABASE_URL).toContain('postgres://')
    // Argon2 defaults applied.
    expect(env.ARGON2_MEMORY_KIB).toBe(19456)
  })

  it('throws a readable, secret-free error when a required key is missing', () => {
    const withoutDb = { ...completeEnv } as Record<string, string>
    delete withoutDb.DATABASE_URL
    expect(() => loadServerEnv(withoutDb as NodeJS.ProcessEnv)).toThrow(/Invalid environment/)
    // The error must not leak the secret value of any present key.
    try {
      loadServerEnv(withoutDb as NodeJS.ProcessEnv)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      expect(message).not.toContain('x'.repeat(32))
    }
  })
})
