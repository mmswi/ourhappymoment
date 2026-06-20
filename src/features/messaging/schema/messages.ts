import { index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { channelEnum, messageStatusEnum } from '@/lib/db/enums'

// Per-recipient delivery ledger. campaign_id is a plain uuid (campaigns owned by 19).
// idempotency_key (unique per wedding) is the single-send guard.
export const messages = pgTable(
  'messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    campaignId: uuid('campaign_id'),
    guestGroupId: uuid('guest_group_id'),
    guestId: uuid('guest_id'),
    channel: channelEnum('channel').notNull(),
    provider: text('provider').notNull(),
    providerMessageId: text('provider_message_id'),
    status: messageStatusEnum('status').notNull().default('queued'),
    error: text('error'),
    idempotencyKey: text('idempotency_key').notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [
    index('messages_wedding_idx').on(t.weddingId),
    index('messages_campaign_idx').on(t.campaignId),
    index('messages_provider_msg_idx').on(t.providerMessageId),
    uniqueIndex('messages_idempotency_idx').on(t.weddingId, t.idempotencyKey),
  ],
)
