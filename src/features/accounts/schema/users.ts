import { pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { citext, timestamps } from '@/lib/db/columns'
import { localeEnum } from '@/lib/db/enums'

// Account holders (newlyweds, planners). NO guests here — guests never have accounts (01 §1).
export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: citext('email').notNull(),
    passwordHash: text('password_hash').notNull(), // argon2id; never logged/returned
    name: text('name').notNull(),
    locale: localeEnum('locale').notNull().default('ro'),
    ...timestamps(),
  },
  (t) => [uniqueIndex('users_email_idx').on(t.email)],
)
