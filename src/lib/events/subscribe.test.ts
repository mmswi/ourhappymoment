import { afterEach, describe, expect, it } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { clearHandlers, runEventHandlers, subscribe } from '@/lib/events/subscribe'

afterEach(() => {
  clearHandlers()
})

describe('event bus', () => {
  it('runs all subscribers in isolation — one failure does not stop the others', async () => {
    let didRunB = false
    subscribe('budget.updated', async () => {
      throw new Error('handler A fails')
    })
    subscribe('budget.updated', async () => {
      didRunB = true
    })

    let didThrow = false
    try {
      await runEventHandlers('budget.updated', { weddingId: randomUUID() })
    } catch {
      didThrow = true
    }

    expect(didRunB).toBe(true) // B ran even though A threw
    expect(didThrow).toBe(true) // aggregate error surfaced so BullMQ retries
  })

  it('rejects an invalid payload (fails fast, never processed)', async () => {
    let didRun = false
    subscribe('budget.updated', async () => {
      didRun = true
    })

    let didThrow = false
    try {
      await runEventHandlers('budget.updated', {})
    } catch {
      didThrow = true
    }

    expect(didThrow).toBe(true)
    expect(didRun).toBe(false)
  })

  it('supports idempotent handlers — run twice yields one effect', async () => {
    const processed = new Set<string>()
    let effects = 0
    subscribe('guest.added', async (payload) => {
      if (processed.has(payload.guestId)) return
      processed.add(payload.guestId)
      effects += 1
    })

    const payload = { weddingId: randomUUID(), guestId: randomUUID() }
    await runEventHandlers('guest.added', payload)
    await runEventHandlers('guest.added', payload)

    expect(effects).toBe(1)
  })
})
