import 'server-only'
import { AppError } from '@/lib/observability/errors'
import { logger } from '@/lib/observability/logger'
import { errorTracker } from '@/lib/observability/monitoring'
import type { ActionResult } from '@/lib/observability/result'

// Wrap an action so expected ActionResults pass through, but an UNHANDLED throw is logged with
// context (server-side only) and returned as a generic failure — never any internal detail.
export const withAction = async <T>(
  name: string,
  fn: () => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> => {
  try {
    return await fn()
  } catch (error) {
    const context = error instanceof AppError ? error.context : {}
    logger.error('action.unexpected', { action: name, error: String(error), ...context })
    errorTracker.captureException(error, { action: name })
    return { ok: false, error: { kind: 'invalid', message: 'errors.common.unexpected' } }
  }
}
