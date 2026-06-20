import { describe, expect, it } from 'bun:test'
import { hashPassword, verifyPassword } from '@/lib/auth/password'

describe('password hashing (argon2id)', () => {
  it('hashes to something other than the plaintext and verifies correctly', async () => {
    const digest = await hashPassword('correct horse battery staple')
    expect(digest).not.toContain('correct horse battery staple')
    expect(digest.startsWith('$argon2id$')).toBe(true)
    expect(await verifyPassword(digest, 'correct horse battery staple')).toBe(true)
  })

  it('rejects a wrong password and never throws on a malformed digest', async () => {
    const digest = await hashPassword('s3cret-pass-phrase')
    expect(await verifyPassword(digest, 'wrong')).toBe(false)
    expect(await verifyPassword('not-a-real-hash', 'whatever')).toBe(false)
  })
})
