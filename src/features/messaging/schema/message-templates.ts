import { pgTable, text, unique, uuid } from 'drizzle-orm/pg-core'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { channelEnum, localeEnum } from '@/lib/db/enums'

// Per-locale, per-channel message content. wedding_id null = global default. AI (30) can generate.
export const messageTemplates = pgTable(
  'message_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id').references(() => weddings.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    locale: localeEnum('locale').notNull(),
    channel: channelEnum('channel').notNull(),
    subject: text('subject'),
    body: text('body').notNull(),
    ...timestamps(),
  },
  (t) => [
    // NULLS NOT DISTINCT so a single global (null wedding) template per key/locale/channel is unique
    // (a unique CONSTRAINT, not an index — only constraints support nullsNotDistinct in drizzle).
    unique('message_templates_unique')
      .on(t.weddingId, t.key, t.locale, t.channel)
      .nullsNotDistinct(),
  ],
)
