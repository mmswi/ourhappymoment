import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'
import { loadServerEnv } from '@/lib/env-core'

// Migration runner: applied on deploy and in test setup. Uses a single short-lived connection
// (max: 1) so it doesn't hold the app pool. Reads committed SQL from ./drizzle.
export const runMigrations = async (databaseUrl?: string) => {
  const env = loadServerEnv()
  const url = databaseUrl ?? env.DATABASE_URL
  // onnotice: silence benign "already exists, skipping" NOTICEs on re-runs (test setup).
  const migrationClient = postgres(url, { max: 1, onnotice: () => {} })
  try {
    const migrationDb = drizzle(migrationClient)
    await migrate(migrationDb, { migrationsFolder: './drizzle' })
  } finally {
    await migrationClient.end()
  }
}

// Allow `bun run src/lib/db/migrate.ts` as a standalone applier (alternative to drizzle-kit migrate).
const isMain = import.meta.main
if (isMain) {
  runMigrations()
    .then(() => {
      console.log('migrations applied')
      process.exit(0)
    })
    .catch((error) => {
      console.error('migration failed', error)
      process.exit(1)
    })
}
