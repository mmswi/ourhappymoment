import { index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core'
import { users } from '@/features/accounts/schema/users'
import { vendors } from '@/features/vendors/schema/vendors'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'
import { moderationStatusEnum, vendorDocumentKindEnum } from '@/lib/db/enums'

// Document metadata; bytes live in R2 (10). Upload/serving via 10's signed flow (deferred — the
// signed-upload endpoints + media scan pipeline land with task 10's storage adapter).
export const vendorDocuments = pgTable(
  'vendor_documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    vendorId: uuid('vendor_id')
      .notNull()
      .references(() => vendors.id, { onDelete: 'cascade' }),
    kind: vendorDocumentKindEnum('kind').notNull(),
    storageKey: text('storage_key').notNull(),
    filename: text('filename').notNull(),
    contentType: text('content_type'),
    size: integer('size'),
    status: moderationStatusEnum('status').notNull().default('pending'), // scan result (10)
    uploadedBy: uuid('uploaded_by').references(() => users.id),
    ...timestamps(),
  },
  (t) => [index('vendor_documents_vendor_idx').on(t.vendorId)],
)
