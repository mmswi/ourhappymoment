import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { guests } from '@/features/guests/schema/guests'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { magicLinkPurposeEnum } from '@/lib/db/enums'

// Issued guest tokens. We store ONLY the token hash (never the token). Single-use audit via
// used_at; Redis backs the rate limits. A link grants exactly one wedding's guest scope (01 §1).
export const magicLinks = pgTable(
  'magic_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    guestId: uuid('guest_id')
      .notNull()
      .references(() => guests.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    purpose: magicLinkPurposeEnum('purpose').notNull().default('all'),
    issuedTo: text('issued_to'), // phone/email the link was sent to (audit)
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [
    index('magic_links_wedding_idx').on(t.weddingId),
    index('magic_links_token_idx').on(t.tokenHash),
    index('magic_links_guest_idx').on(t.guestId),
  ],
)
