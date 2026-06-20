import { index, pgTable, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { users } from '@/features/accounts/schema/users'
import { organizations } from '@/features/crm/schema/organizations'
import { timestamps } from '@/lib/db/columns'
import { orgRoleEnum } from '@/lib/db/enums'

export const organizationMembers = pgTable(
  'organization_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    orgRole: orgRoleEnum('org_role').notNull().default('member'),
    invitedBy: uuid('invited_by').references(() => users.id),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('organization_members_unique').on(t.organizationId, t.userId),
    index('organization_members_org_idx').on(t.organizationId),
    index('organization_members_user_idx').on(t.userId),
  ],
)
