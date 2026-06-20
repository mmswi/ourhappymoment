import type { Config } from 'drizzle-kit'

// Each feature owns its tables under features/<x>/schema/*.ts; drizzle-kit follows their imports
// (shared enums in lib/db/enums.ts, helpers in lib/db/columns.ts). Migrations are committed SQL.
// Bun auto-loads .env, so DATABASE_URL (PG on localhost:5433) is available here.
const config: Config = {
  dialect: 'postgresql',
  // Include enums.ts so drizzle-kit registers the shared pgEnums (CREATE TYPE), not just tables.
  schema: ['./src/features/**/schema/*.ts', './src/lib/db/enums.ts'],
  out: './drizzle',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgres://ohm:ohm@localhost:5433/ourhappymoment',
  },
  strict: true,
  verbose: true,
}

export default config
