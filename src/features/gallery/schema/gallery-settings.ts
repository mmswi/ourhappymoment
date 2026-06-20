import { pgTable, uuid } from 'drizzle-orm/pg-core'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { galleryModerationModeEnum } from '@/lib/db/enums'

// Per-wedding feed policy (1:1). Created lazily (default manual) on first read/write.
export const gallerySettings = pgTable('gallery_settings', {
  weddingId: uuid('wedding_id')
    .primaryKey()
    .references(() => weddings.id, { onDelete: 'cascade' }),
  moderationMode: galleryModerationModeEnum('moderation_mode').notNull().default('manual'),
  ...timestamps(),
})
