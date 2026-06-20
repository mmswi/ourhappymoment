import {
  seedDefaultBudgetCategories,
  setItemActualFromVendor,
} from '@/features/budget/server/mutations'
import { getWeddingCurrency } from '@/features/weddings/server/queries'
import { emit } from '@/lib/events/emit'
import { subscribe } from '@/lib/events/subscribe'
import { invalidate } from '@/lib/redis/cache'
import { cacheKey } from '@/lib/redis/keys'

// New wedding → seed the seven default budget categories (idempotent).
subscribe('wedding.created', async ({ weddingId }) => {
  const currency = (await getWeddingCurrency(weddingId)) ?? 'RON'
  await seedDefaultBudgetCategories(weddingId, currency)
})

// A vendor payment changed → recompute actuals for vendor-linked items FROM SOURCE (idempotent;
// replaying the event yields the same actual_minor — never a blind increment). Then signal analytics.
subscribe('vendor.payment_recorded', async ({ weddingId, vendorId }) => {
  await setItemActualFromVendor(weddingId, vendorId)
  await invalidate([cacheKey.analytics(weddingId, 'budgetStatus')])
  await emit('budget.updated', { weddingId })
})
