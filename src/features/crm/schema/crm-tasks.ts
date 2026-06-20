import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { users } from '@/features/accounts/schema/users'
import { crmClients } from '@/features/crm/schema/crm-clients'
import { organizations } from '@/features/crm/schema/organizations'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { crmTaskStatusEnum } from '@/lib/db/enums'

export const crmTasks = pgTable(
  'crm_tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    weddingId: uuid('wedding_id').references(() => weddings.id, { onDelete: 'set null' }),
    clientId: uuid('client_id').references(() => crmClients.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    description: text('description'),
    dueDate: timestamp('due_date', { withTimezone: true }),
    status: crmTaskStatusEnum('status').notNull().default('todo'),
    assigneeUserId: uuid('assignee_user_id').references(() => users.id),
    ...timestamps(),
  },
  (t) => [
    index('crm_tasks_status_idx').on(t.organizationId, t.status),
    index('crm_tasks_due_idx').on(t.organizationId, t.dueDate),
    index('crm_tasks_assignee_idx').on(t.assigneeUserId),
  ],
)
