import { index, jsonb, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { users } from '@/features/accounts/schema/users'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { aiGenerationKindEnum, aiGenerationStatusEnum, localeEnum } from '@/lib/db/enums'

// The generation ledger (30). `output` is content (per-locale), not a UI string. Regenerate = new row.
export const aiGenerations = pgTable(
  'ai_generations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    kind: aiGenerationKindEnum('kind').notNull(),
    locale: localeEnum('locale').notNull().default('ro'),
    params: jsonb('params').$type<Record<string, unknown>>(), // the validated brief (couple's input)
    prompt: text('prompt'), // composed prompt, redacted before persist (13)
    output: text('output'), // the draft; null until ready
    model: text('model'),
    status: aiGenerationStatusEnum('status').notNull().default('queued'),
    error: text('error'), // i18n-key class, never raw provider/stack
    createdBy: uuid('created_by').references(() => users.id),
    ...timestamps(),
  },
  (t) => [
    index('ai_generations_wedding_idx').on(t.weddingId),
    index('ai_generations_kind_idx').on(t.weddingId, t.kind, t.locale),
  ],
)
