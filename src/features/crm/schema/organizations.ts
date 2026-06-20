import { index, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { users } from '@/features/accounts/schema/users'
import { timestamps } from '@/lib/db/columns'

// The agency tenant (32). Does NOT import weddings — weddings reference organizations (one-way).
export const organizations = pgTable(
  'organizations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    ownerUserId: uuid('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    ...timestamps(),
  },
  (t) => [index('organizations_owner_idx').on(t.ownerUserId)],
)
