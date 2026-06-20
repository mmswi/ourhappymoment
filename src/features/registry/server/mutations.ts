import 'server-only'
import { and, eq, sql } from 'drizzle-orm'
import { registryContributions } from '@/features/registry/schema/registry-contributions'
import { registryItems } from '@/features/registry/schema/registry-items'
import type { RegistryItemInput } from '@/features/registry/validation'
import { db } from '@/lib/db/client'

export type RegistryItemRow = typeof registryItems.$inferSelect

export const createRegistryItem = async (
  input: RegistryItemInput,
  currency: string,
): Promise<string> => {
  const max = await db
    .select({ m: sql<number>`coalesce(max(${registryItems.sortOrder}), -1)::int` })
    .from(registryItems)
    .where(eq(registryItems.weddingId, input.weddingId))
  const rows = await db
    .insert(registryItems)
    .values({
      weddingId: input.weddingId,
      kind: input.kind,
      title: input.title,
      description: input.description ?? null,
      targetMinor: input.targetMinor ?? null,
      url: input.url ?? null,
      currency,
      sortOrder: (max[0]?.m ?? -1) + 1,
    })
    .returning({ id: registryItems.id })
  const id = rows[0]?.id
  if (!id) throw new Error('createRegistryItem: insert returned no row')
  return id
}

export const archiveRegistryItem = async (weddingId: string, itemId: string): Promise<boolean> => {
  const result = await db
    .update(registryItems)
    .set({ status: 'archived', updatedAt: new Date() })
    .where(and(eq(registryItems.id, itemId), eq(registryItems.weddingId, weddingId)))
    .returning({ id: registryItems.id })
  return result.length > 0
}

// Returns { itemId } for the event, or null if the item isn't in this wedding / has wrong currency.
export const recordContribution = async (input: {
  weddingId: string
  registryItemId: string
  guestId?: string
  amountMinor: number
  message?: string
  status: 'pending' | 'confirmed'
}): Promise<string | null> => {
  const [item] = await db
    .select({ id: registryItems.id, currency: registryItems.currency })
    .from(registryItems)
    .where(
      and(eq(registryItems.id, input.registryItemId), eq(registryItems.weddingId, input.weddingId)),
    )
    .limit(1)
  if (!item) return null
  const rows = await db
    .insert(registryContributions)
    .values({
      weddingId: input.weddingId,
      registryItemId: input.registryItemId,
      guestId: input.guestId ?? null,
      amountMinor: input.amountMinor,
      currency: item.currency, // derive from the item (single-currency MVP)
      message: input.message ?? null,
      status: input.status,
    })
    .returning({ id: registryContributions.id })
  return rows[0]?.id ?? null
}

export const confirmContribution = async (
  weddingId: string,
  contributionId: string,
): Promise<string | null> => {
  const rows = await db
    .update(registryContributions)
    .set({ status: 'confirmed', updatedAt: new Date() })
    .where(
      and(
        eq(registryContributions.id, contributionId),
        eq(registryContributions.weddingId, weddingId),
      ),
    )
    .returning({ itemId: registryContributions.registryItemId })
  return rows[0]?.itemId ?? null
}

// received_minor = SUM(confirmed) — recomputed, never incremented (idempotent under retry).
export const recomputeReceivedMinor = async (weddingId: string, itemId: string): Promise<void> => {
  const [agg] = await db
    .select({ total: sql<number>`coalesce(sum(${registryContributions.amountMinor}), 0)::int` })
    .from(registryContributions)
    .where(
      and(
        eq(registryContributions.registryItemId, itemId),
        eq(registryContributions.status, 'confirmed'),
      ),
    )
  await db
    .update(registryItems)
    .set({ receivedMinor: agg?.total ?? 0, updatedAt: new Date() })
    .where(and(eq(registryItems.id, itemId), eq(registryItems.weddingId, weddingId)))
}
