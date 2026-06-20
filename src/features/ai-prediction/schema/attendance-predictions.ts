import { index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { weddings } from '@/features/weddings/schema/weddings'
import { timestamps } from '@/lib/db/columns'

// PREDICTED ≠ ACTUAL (31). Separate table; never read by the actual-count path. Ranges, not points.
export const attendancePredictions = pgTable(
  'attendance_predictions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    weddingId: uuid('wedding_id')
      .notNull()
      .references(() => weddings.id, { onDelete: 'cascade' }),
    computedAt: timestamp('computed_at', { withTimezone: true }).notNull().defaultNow(),
    expectedMin: integer('expected_min').notNull(),
    expectedMax: integer('expected_max').notNull(),
    expectedPoint: integer('expected_point').notNull(),
    noShowProbabilityPercent: integer('no_show_probability_percent').notNull(),
    confidence: text('confidence').notNull(), // low | medium | high
    mealEstimates: jsonb('meal_estimates').$type<Record<string, number>>(),
    accommodationEstimate: integer('accommodation_estimate').notNull().default(0),
    model: text('model').notNull(), // 'baseline' or a resolved Claude model id
    inputs: jsonb('inputs').$type<Record<string, unknown>>(),
    ...timestamps(),
  },
  (t) => [index('attendance_predictions_wedding_idx').on(t.weddingId, t.computedAt)],
)
