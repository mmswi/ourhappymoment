import { type EventName, type EventPayload, eventRegistry } from '@/lib/events/registry'
import { logger } from '@/lib/observability/logger'

// Handler registry (pure — no server-only) so the worker and tests can register/run handlers.
// Many handlers may subscribe to one event; each runs in isolation.
type AnyHandler = (payload: unknown) => Promise<void>

const handlers = new Map<EventName, AnyHandler[]>()

export const subscribe = <N extends EventName>(
  name: N,
  handler: (payload: EventPayload<N>) => Promise<void>,
): void => {
  const list = handlers.get(name) ?? []
  list.push(handler as AnyHandler)
  handlers.set(name, list)
}

export const getHandlers = (name: EventName): AnyHandler[] => handlers.get(name) ?? []

// For tests that need a clean slate.
export const clearHandlers = (): void => handlers.clear()

// The `events` worker calls this. Parses the payload via the registry, then runs every subscribed
// handler in ISOLATION (one failing handler doesn't stop the others). If any handler failed, it
// throws so BullMQ retries the whole event job — handlers MUST be idempotent for safe redelivery.
export const runEventHandlers = async (name: EventName, rawPayload: unknown): Promise<void> => {
  const schema = eventRegistry[name]
  const parsed = schema.safeParse(rawPayload)
  if (!parsed.success) {
    logger.error('event.invalid_payload', { event: name, issues: parsed.error.issues })
    throw new Error(`invalid payload for event ${name}`)
  }

  const subscribers = getHandlers(name)
  const results = await Promise.allSettled(subscribers.map((handler) => handler(parsed.data)))

  const failures = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
  for (const failure of failures) {
    logger.error('event.handler_failed', { event: name, reason: String(failure.reason) })
  }
  const hasFailures = failures.length > 0
  if (hasFailures) {
    throw new AggregateError(
      failures.map((f) => f.reason),
      `${failures.length} handler(s) failed for ${name}`,
    )
  }
}
