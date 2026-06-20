import { date, index, integer, pgTable, timestamp, uuid } from 'drizzle-orm/pg-core'
import { vendors } from '@/features/vendors/schema/vendors'
import { weddings } from '@/features/weddings/schema/weddings'
import { currencyColumn, timestamps } from '@/lib/db/columns'
import { paymentKindEnum, paymentStatusEnum } from '@/lib/db/enums'

export const vendorPayments = pgTable(
  'vendor_payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    kind: paymentKindEnum('kind').notNull().default('installment'),
    amountMinor: integer('amount_minor').notNull(),
    currency: currencyColumn(),
    dueDate: date('due_date'),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    status: paymentStatusEnum('status').notNull().default('planned'),
    ...timestamps(),
  },
  (t) => [
    index('vendor_payments_wedding_idx').on(t.weddingId),
    index('vendor_payments_vendor_idx').on(t.vendorId),
    index('vendor_payments_status_idx').on(t.weddingId, t.status),
    index('vendor_payments_due_idx').on(t.weddingId, t.dueDate),
  ],
)
