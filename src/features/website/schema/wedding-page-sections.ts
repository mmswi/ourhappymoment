import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { weddingPages } from '@/features/website/schema/wedding-pages'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { pageSectionTypeEnum } from '@/lib/db/enums'

// Per-locale authored content; shape depends on `type` (see validation: SectionContent).
type LocalizedContent = Record<string, Record<string, unknown>>

export const weddingPageSections = pgTable(
  'wedding_page_sections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    weddingPageId: uuid('wedding_page_id')
      .notNull()
      .references(() => weddingPages.id, { onDelete: 'cascade' }),
    type: pageSectionTypeEnum('type').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    isVisible: boolean('is_visible').notNull().default(true),
    content: jsonb('content').$type<LocalizedContent>(),
    mediaKey: text('media_key'),
    ...timestamps(),
  },
  (t) => [
    index('wedding_page_sections_wedding_idx').on(t.weddingId),
    uniqueIndex('wedding_page_sections_type_idx').on(t.weddingPageId, t.type),
    index('wedding_page_sections_order_idx').on(t.weddingPageId, t.sortOrder),
  ],
)
