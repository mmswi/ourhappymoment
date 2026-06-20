// NO 'server-only' guard here — the standalone worker imports this directly.
// (A 'server-only' module resolves to a throw-stub outside Next's bundler.)
import { z } from 'zod'

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // data layer
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  // auth (07): session signing + Argon2id params
  SESSION_SECRET: z.string().min(32),
  ARGON2_MEMORY_KIB: z.coerce.number().int().positive().default(19456),
  ARGON2_TIME_COST: z.coerce.number().int().positive().default(2),
  ARGON2_PARALLELISM: z.coerce.number().int().positive().default(1),
  // worker (05): per-queue concurrency
  WORKER_CONCURRENCY: z.coerce.number().int().positive().default(5),
  // public app url (also used server-side to build absolute links: magic links etc.)
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  // providers — all worker-only, behind interfaces (README §3). Optional in dev/test.
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  WHATSAPP_ACCESS_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET_PRIVATE: z.string().optional(),
  R2_BUCKET_PUBLIC: z.string().optional(),
  R2_PUBLIC_BASE_URL: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
})

export type ServerEnv = z.infer<typeof serverEnvSchema>

// Pure given an injected source; throws a readable, secret-free error (field paths, not values).
export const loadServerEnv = (source: NodeJS.ProcessEnv = process.env): ServerEnv => {
  const result = serverEnvSchema.safeParse(source)
  const isValid = result.success
  if (!isValid) {
    throw new Error(`Invalid environment:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}
