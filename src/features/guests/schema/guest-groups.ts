import { index, integer, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'

// The invitation unit / household. One magic link per group (01 §3).
export const guestGroups = pgTable(
  'guest_groups',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    label: text('label').notNull(), // "Familia Popescu", "Ana & George"
    primaryContactName: text('primary_contact_name'),
    primaryContactPhone: text('primary_contact_phone'),
    primaryContactEmail: text('primary_contact_email'),
    invitationCode: text('invitation_code').notNull(), // the magic-link target for this household
    invitedHeadcount: integer('invited_headcount'),
    notes: text('notes'),
    ...timestamps(),
  },
  (t) => [
    index('guest_groups_wedding_idx').on(t.weddingId),
    uniqueIndex('guest_groups_code_idx').on(t.weddingId, t.invitationCode),
  ],
)
