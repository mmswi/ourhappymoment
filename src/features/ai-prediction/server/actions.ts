'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { computeAndStorePrediction } from '@/features/ai-prediction/server/predict'
import { authorizeMember } from '@/lib/auth/access'
import { getPrincipal } from '@/lib/auth/session'
import { withAction } from '@/lib/observability/action-wrapper'
import {
  type ActionResult,
  invalid,
  ok,
  rateLimited,
  unauthorized,
} from '@/lib/observability/result'
import { rateLimit } from '@/lib/redis/rate-limit'

const requestSchema = z.object({ weddingId: z.uuid() })

// Premium estimate. Baseline is cheap → computed inline; the AI-refined variant would move to the
// ai queue (TODO 31). ai.use-gated + rate-limited.
export const requestPredictionAction = async (
  raw: unknown,
): Promise<ActionResult<{ computed: true }>> =>
  withAction('prediction.request', async () => {
    const parsed = requestSchema.safeParse(raw)
    if (!parsed.success) return invalid(parsed.error)
    const access = await authorizeMember(parsed.data.weddingId, 'ai.use')
    if (!access.ok) return access.error
    const principal = await getPrincipal()
    if (principal.type !== 'user') return unauthorized()

    const limit = await rateLimit({
      action: 'ai-generate',
      key: `${parsed.data.weddingId}:${principal.userId}`,
      limit: 30,
      windowSeconds: 3600,
    })
    if (!limit.ok) return rateLimited(limit.retryAfterSeconds)

    await computeAndStorePrediction(parsed.data.weddingId)
    revalidatePath(`/weddings/${parsed.data.weddingId}/analytics`)
    return ok({ computed: true })
  })
