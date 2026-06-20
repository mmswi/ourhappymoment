import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { eq } from 'drizzle-orm'
import { messageTemplates } from '@/features/messaging/schema/message-templates'
import { upsertTemplate } from '@/features/messaging/server/mutations'
import { getTemplate } from '@/features/messaging/server/queries'
import { db } from '@/lib/db/client'
import { runMigrations } from '@/lib/db/migrate'

const suffix = `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`
const key = `invitation-${suffix}`

beforeAll(async () => {
  await runMigrations()
  // global EN default + RO default
  await upsertTemplate({ weddingId: null, key, locale: 'en', channel: 'email', body: 'EN default' })
  await upsertTemplate({ weddingId: null, key, locale: 'ro', channel: 'email', body: 'RO default' })
})

afterAll(async () => {
  await db.delete(messageTemplates).where(eq(messageTemplates.key, key))
})

describe('getTemplate fallback', () => {
  it('returns the global same-locale template when no wedding override exists', async () => {
    const found = await getTemplate({
      weddingId: '00000000-0000-0000-0000-000000000000',
      key,
      locale: 'ro',
      channel: 'email',
    })
    expect(found?.body).toBe('RO default')
  })

  it('falls back to the base locale (en) when the requested locale is missing', async () => {
    const found = await getTemplate({
      weddingId: '00000000-0000-0000-0000-000000000000',
      key,
      locale: 'de', // no DE template
      channel: 'email',
    })
    expect(found?.body).toBe('EN default')
  })

  it('upsert is idempotent (updates body, not duplicates)', async () => {
    await upsertTemplate({ weddingId: null, key, locale: 'en', channel: 'email', body: 'EN v2' })
    const rows = await db.select().from(messageTemplates).where(eq(messageTemplates.key, key))
    const enGlobals = rows.filter((r) => r.weddingId === null && r.locale === 'en')
    expect(enGlobals).toHaveLength(1)
    expect(enGlobals[0]?.body).toBe('EN v2')
  })
})
