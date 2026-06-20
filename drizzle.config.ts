import type { Config } from 'drizzle-kit'

// Placeholder shape — 03-database-drizzle fleshes out schema globs + migration setup.
// drizzle-kit runs via its own bundler, so it reads DATABASE_URL from the process env.
const config: Config = {
  dialect: 'postgresql',
  schema: './src/features/**/schema/*.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgres://localhost:5432/ourhappymoment',
  },
  strict: true,
  verbose: true,
}

export default config
