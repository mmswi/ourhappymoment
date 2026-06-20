import { index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { users } from '@/features/accounts/schema/users'
import { guests } from '@/features/guests/schema/guests'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { mediaTypeEnum, moderationStatusEnum } from '@/lib/db/enums'

export const photos = pgTable(
  'photos',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    uploadedByGuestId: uuid('uploaded_by_guest_id').references(() => guests.id, {
      onDelete: 'set null',
    }),
    storageKey: text('storage_key').notNull(),
    thumbnailKey: text('thumbnail_key'),
    variants: jsonb('variants').$type<Record<string, string>>(), // sm/md/lg keys from 10
    type: mediaTypeEnum('type').notNull().default('photo'),
    contentType: text('content_type'),
    size: integer('size'),
    width: integer('width'),
    height: integer('height'),
    duration: integer('duration'),
    status: moderationStatusEnum('status').notNull().default('pending'),
    caption: text('caption'),
    approvedBy: uuid('approved_by').references(() => users.id),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [index('photos_feed_idx').on(t.weddingId, t.status, t.createdAt)],
)
