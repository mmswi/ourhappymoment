import 'server-only'
import { and, asc, eq } from 'drizzle-orm'
import { guests } from '@/features/guests/schema/guests'
import { tables } from '@/features/tables/schema/tables'
import { db } from '@/lib/db/client'

export type SeatedGuest = {
  id: string
  firstName: string
  lastName: string
  tableId: string | null
}
export type PlanTable = {
  id: string
  name: string
  shape: string
  capacity: number
  kind: string
  seated: SeatedGuest[]
}
export type SeatingPlan = { tables: PlanTable[]; unseated: SeatedGuest[] }

// One batched read for the whole plan (no N+1). Unseated = attending guests with no table.
export const getSeatingPlan = async (weddingId: string): Promise<SeatingPlan> => {
  const [tableRows, guestRows] = await Promise.all([
    db.select().from(tables).where(eq(tables.weddingId, weddingId)).orderBy(asc(tables.sortOrder)),
    db
      .select({
        id: guests.id,
        firstName: guests.firstName,
        lastName: guests.lastName,
        tableId: guests.tableId,
        isAttending: guests.isAttending,
      })
      .from(guests)
      .where(eq(guests.weddingId, weddingId)),
  ])

  const seatedByTable = new Map<string, SeatedGuest[]>()
  const unseated: SeatedGuest[] = []
  for (const g of guestRows) {
    const guest: SeatedGuest = {
      id: g.id,
      firstName: g.firstName,
      lastName: g.lastName,
      tableId: g.tableId,
    }
    if (g.tableId) {
      const list = seatedByTable.get(g.tableId) ?? []
      list.push(guest)
      seatedByTable.set(g.tableId, list)
    } else if (g.isAttending !== false) {
      // Show attending + not-yet-responded guests as candidates to seat; declined are excluded.
      unseated.push(guest)
    }
  }

  return {
    tables: tableRows.map((t) => ({
      id: t.id,
      name: t.name,
      shape: t.shape,
      capacity: t.capacity,
      kind: t.kind,
      seated: seatedByTable.get(t.id) ?? [],
    })),
    unseated,
  }
}

export const countSeated = async (weddingId: string, tableId: string): Promise<number> => {
  const rows = await db
    .select({ id: guests.id })
    .from(guests)
    .where(and(eq(guests.weddingId, weddingId), eq(guests.tableId, tableId)))
  return rows.length
}
