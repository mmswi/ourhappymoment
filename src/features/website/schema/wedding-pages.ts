import { index, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { pageTemplateEnum } from '@/lib/db/enums'

type SeoByLocale = Record<string, { title?: string; description?: string }>

// Per-wedding public-site config (1:1 with weddings).
export const weddingPages = pgTable(
  'wedding_pages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    template: pageTemplateEnum('template').notNull().default('classic'),
    themeTokens: jsonb('theme_tokens').$type<Record<string, string>>(),
    seo: jsonb('seo').$type<SeoByLocale>(),
    ogImageKey: text('og_image_key'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [uniqueIndex('wedding_pages_wedding_idx').on(t.weddingId)],
)
