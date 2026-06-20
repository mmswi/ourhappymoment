import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { users } from '@/features/accounts/schema/users'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'

// ZIP export job output (built by 10's media worker). status: requested/building/ready/failed.
export const galleryExports = pgTable(
  'gallery_exports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('requested'),
    storageKey: text('storage_key'),
    requestedBy: uuid('requested_by').references(() => users.id),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [index('gallery_exports_wedding_idx').on(t.weddingId)],
)
