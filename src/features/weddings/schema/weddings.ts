import { pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { users } from '@/features/accounts/schema/users'
import { organizations } from '@/features/crm/schema/organizations'
import { timestamps } from '@/lib/db/columns'
import { localeEnum, weddingStatusEnum } from '@/lib/db/enums'

// Tenant root. slug is display routing only — access is never inferred from it (always re-checked).
export const weddings = pgTable(
  'weddings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    coupleNames: text('couple_names').notNull(),
    eventDate: timestamp('event_date', { withTimezone: true }), // UTC; drives reminders/countdown
    defaultLocale: localeEnum('default_locale').notNull().default('ro'),
    currency: text('currency').notNull().default('RON'), // single operating currency (01 §6)
    status: weddingStatusEnum('status').notNull().default('draft'),
    visibility: text('visibility').notNull().default('unlisted'), // public | unlisted
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    // Pro tier (32): nullable link to an agency. Access composes via authorize() — no row fan-out.
    organizationId: uuid('organization_id').references(() => organizations.id, {
      onDelete: 'set null',
    }),
    ...timestamps(),
  },
  (t) => [uniqueIndex('weddings_slug_idx').on(t.slug)],
)
