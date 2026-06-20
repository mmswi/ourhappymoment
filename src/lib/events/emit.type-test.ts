import { emit } from '@/lib/events/emit'

// Compile-time test (checked by `tsc --noEmit`, not the runtime test runner). A mistyped emit
// must NOT compile — each @ts-expect-error fails the build if the error disappears.
export const typeTests = async (): Promise<void> => {
  await emit('rsvp.submitted', {
    weddingId: '11111111-1111-1111-1111-111111111111',
    guestGroupId: '22222222-2222-2222-2222-222222222222',
    status: 'confirmed',
  })

  // @ts-expect-error unknown event name
  await emit('does.not.exist', { weddingId: 'x' })

  // @ts-expect-error missing required fields (guestGroupId, status)
  await emit('rsvp.submitted', { weddingId: 'x' })

  // @ts-expect-error invalid status literal
  await emit('rsvp.submitted', { weddingId: 'x', guestGroupId: 'y', status: 'maybe' })
}
