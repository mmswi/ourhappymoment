import 'server-only'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { schema } from '@/lib/db/schema'
import { serverEnv } from '@/lib/env'

// One long-lived connection pool for the Node runtime (not edge). postgres.js manages the pool.
// Deviation from 03 (which names node-postgres `pg`): postgres.js is equivalent here — a long-lived
// pool — and integrates cleanly with Drizzle + Bun. Documented in memory/build-progress.

const poolSize = serverEnv.NODE_ENV === 'production' ? 20 : 10

const queryClient = postgres(serverEnv.DATABASE_URL, {
  max: poolSize,
  // Keep idle connections modest; long-lived server holds the pool.
  idle_timeout: 20,
})

export const db = drizzle(queryClient, { schema })

export type Db = typeof db
export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

// Wrap multi-table mutations so they commit or roll back together. The callback receives a tx
// that has the same query API as `db`.
export const withTransaction = async <T>(fn: (tx: DbTransaction) => Promise<T>): Promise<T> => {
  return db.transaction(fn)
}
