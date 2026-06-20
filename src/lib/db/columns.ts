import { customType, integer, text, timestamp } from 'drizzle-orm/pg-core'

// Case-insensitive text for emails (Postgres `citext` extension; created in the first migration).
export const citext = customType<{ data: string }>({
  dataType: () => 'citext',
})

// Standard created_at / updated_at (timestamptz, UTC, default now()). Spread into a table def.
// Touch updatedAt explicitly in mutations.
export const timestamps = () => ({
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

// Money: integer minor units (bani/cents) + a currency column. Never floats (01 §6).
// One currency per wedding (MVP); per-row currency must equal weddings.currency (validated in mutations).
export const moneyMinor = (name: string) => integer(name).notNull().default(0)
export const currencyColumn = () => text('currency').notNull().default('RON')
