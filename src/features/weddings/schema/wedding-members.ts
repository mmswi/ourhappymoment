import { index, pgTable, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { users } from '@/features/accounts/schema/users'
import { weddings } from '@/features/weddings/schema/weddings'
import { memberRoleEnum } from '@/lib/db/enums'

// Membership join: users (newlywed/planner) × weddings. Guests are NOT members (01 §1).
export const weddingMembers = pgTable(
  'wedding_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: memberRoleEnum('role').notNull(),
    invitedBy: uuid('invited_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('wedding_members_unique').on(t.weddingId, t.userId),
    index('wedding_members_wedding_idx').on(t.weddingId),
    index('wedding_members_user_idx').on(t.userId),
  ],
)
