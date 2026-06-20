import 'server-only'
import { type EventName, type EventPayload, eventRegistry } from '@/lib/events/registry'
import { enqueue } from '@/lib/queue/queues'

// The ONLY way to produce a domain event. Called after the DB commit in the action pipeline
// (00 §1.1 step 4). It only enqueues onto the `events` queue — never awaits slow work here.
export const emit = async <N extends EventName>(
  name: N,
  payload: EventPayload<N>,
): Promise<void> => {
  const validated = eventRegistry[name].parse(payload) // defensive; types already guarantee shape
  await enqueue('events', name, validated)
}
