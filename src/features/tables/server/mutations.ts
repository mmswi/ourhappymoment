import 'server-only'
import { and, eq, sql } from 'drizzle-orm'
import { guests } from '@/features/guests/schema/guests'
import { hasCapacityFor } from '@/features/tables/domain/capacity'
import { tables } from '@/features/tables/schema/tables'
import type { TableInput } from '@/features/tables/validation'
import { db, withTransaction } from '@/lib/db/client'

export type TableRow = typeof tables.$inferSelect

export const createTable = async (input: TableInput): Promise<TableRow> => {
  const max = await db
    .select({ m: sql<number>`coalesce(max(${tables.sortOrder}), -1)::int` })
    .from(tables)
    .where(eq(tables.weddingId, input.weddingId))
  const rows = await db
    .insert(tables)
    .values({ ...input, sortOrder: (max[0]?.m ?? -1) + 1 })
    .returning()
  const row = rows[0]
  if (!row) throw new Error('createTable: insert returned no row')
  return row
}

export const updateTable = async ({
  weddingId,
  tableId,
  ...patch
}: TableInput & { tableId: string }): Promise<boolean> => {
  const result = await db
    .update(tables)
    .set({ ...patch, updatedAt: new Date() })
    .where(and(eq(tables.id, tableId), eq(tables.weddingId, weddingId)))
    .returning({ id: tables.id })
  return result.length > 0
}

export const deleteTable = async (weddingId: string, tableId: string): Promise<boolean> => {
  // FK set-null unseats guests (doesn't delete them).
  const result = await db
    .delete(tables)
    .where(and(eq(tables.id, tableId), eq(tables.weddingId, weddingId)))
    .returning({ id: tables.id })
  return result.length > 0
}

type AssignResult = { ok: true } | { ok: false; reason: 'not_found' | 'over_capacity' }

// Seat assignment validates capacity + same-wedding membership server-side (01 §7). The capacity
// check + write run in one txn to keep the count honest under concurrent assigns.
export const assignSeat = async (
  weddingId: string,
  guestId: string,
  tableId: string,
  seatNumber?: number,
): Promise<AssignResult> => {
  return withTransaction(async (tx) => {
    const [table] = await tx
      .select({ id: tables.id, capacity: tables.capacity })
      .from(tables)
      .where(and(eq(tables.id, tableId), eq(tables.weddingId, weddingId)))
      .limit(1)
    if (!table) return { ok: false, reason: 'not_found' as const }

    const [guest] = await tx
      .select({ id: guests.id, tableId: guests.tableId })
      .from(guests)
      .where(and(eq(guests.id, guestId), eq(guests.weddingId, weddingId)))
      .limit(1)
    if (!guest) return { ok: false, reason: 'not_found' as const }

    const alreadyHere = guest.tableId === tableId
    if (!alreadyHere) {
      const seated = await tx
        .select({ id: guests.id })
        .from(guests)
        .where(and(eq(guests.weddingId, weddingId), eq(guests.tableId, tableId)))
      if (!hasCapacityFor(seated.length, table.capacity)) {
        return { ok: false, reason: 'over_capacity' as const }
      }
    }

    await tx
      .update(guests)
      .set({ tableId, seatNumber: seatNumber ?? null, updatedAt: new Date() })
      .where(and(eq(guests.id, guestId), eq(guests.weddingId, weddingId)))
    return { ok: true as const }
  })
}

export const unassignSeat = async (weddingId: string, guestId: string): Promise<void> => {
  await db
    .update(guests)
    .set({ tableId: null, seatNumber: null, updatedAt: new Date() })
    .where(and(eq(guests.id, guestId), eq(guests.weddingId, weddingId)))
}
