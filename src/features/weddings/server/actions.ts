'use server'

import { revalidatePath } from 'next/cache'
import { createWedding } from '@/features/weddings/server/mutations'
import { toWeddingView, type WeddingView } from '@/features/weddings/types'
import { createWeddingSchema, inviteMemberSchema } from '@/features/weddings/validation'
import { authorizeMember } from '@/lib/auth/access'
import { getPrincipal } from '@/lib/auth/session'
import { emit } from '@/lib/events/emit'
import { withAction } from '@/lib/observability/action-wrapper'
import { type ActionResult, invalid, ok, unauthorized } from '@/lib/observability/result'

// validate → authorize → mutate → emit → revalidate (00 §1.1).

export const createWeddingAction = async (raw: unknown): Promise<ActionResult<WeddingView>> =>
  withAction('wedding.create', async () => {
    const parsed = createWeddingSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)

    // wedding.create is membership-free — any authenticated user may create one (becomes a member).
    const principal = await getPrincipal()
    if (principal.type !== 'user') return unauthorized()

    // TODO(review): creator role is 'newlywed' by default; 14/32 set 'planner' from account/org context.
    const wedding = await createWedding({
      createdBy: principal.userId,
      coupleNames: parsed.data.coupleNames,
      eventDate: parsed.data.eventDate,
      defaultLocale: parsed.data.defaultLocale,
      role: 'newlywed',
    })

    await emit('wedding.created', { weddingId: wedding.id, createdBy: principal.userId })
    revalidatePath('/dashboard')
    return ok(toWeddingView(wedding))
  })

export const inviteMemberAction = async (raw: unknown): Promise<ActionResult<{ invited: true }>> =>
  withAction('member.invite', async () => {
    const parsed = inviteMemberSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)

    const access = await authorizeMember(parsed.data.weddingId, 'member.manage')
    if (!access.ok) return access.error

    // The invitee may not have an account yet; 09 sends the invite email, 14 creates the
    // membership row on acceptance/registration.
    await emit('member.invited', {
      weddingId: parsed.data.weddingId,
      email: parsed.data.email,
      role: parsed.data.role,
    })
    return ok({ invited: true })
  })
