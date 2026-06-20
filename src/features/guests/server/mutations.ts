import 'server-only'
import { randomBytes } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { guestGroups } from '@/features/guests/schema/guest-groups'
import { guests } from '@/features/guests/schema/guests'
import { db, withTransaction } from '@/lib/db/client'

export type GuestRow = typeof guests.$inferSelect
export type GuestGroupRow = typeof guestGroups.$inferSelect

// Short, unambiguous invitation code (no 0/O/1/I). The magic link targets this household.
const newInvitationCode = (): string => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = randomBytes(8)
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')
}

type AddGroupInput = {
  weddingId: string
  label: string
  primaryContactName?: string
  primaryContactPhone?: string
  primaryContactEmail?: string
  invitedHeadcount?: number
  notes?: string
}

export const addGuestGroup = async (input: AddGroupInput): Promise<GuestGroupRow> => {
  const rows = await db
    .insert(guestGroups)
    .values({ ...input, invitationCode: newInvitationCode() })
    .returning()
  const row = rows[0]
  if (!row) throw new Error('addGuestGroup: insert returned no row')
  return row
}

// Confirm a group belongs to the wedding before touching it (01 §7 — FKs can't cross-check tenancy).
const groupBelongsToWedding = async (groupId: string, weddingId: string): Promise<boolean> => {
  const rows = await db
    .select({ id: guestGroups.id })
    .from(guestGroups)
    .where(and(eq(guestGroups.id, groupId), eq(guestGroups.weddingId, weddingId)))
    .limit(1)
  return rows.length > 0
}

type AddGuestInput = {
  weddingId: string
  guestGroupId: string
  firstName: string
  lastName: string
  phone?: string
  email?: string
  ageBand: 'adult' | 'child'
  isPrimaryContact: boolean
  dietary?: string
  notes?: string
}

export const addGuest = async (input: AddGuestInput): Promise<GuestRow | null> => {
  const ok = await groupBelongsToWedding(input.guestGroupId, input.weddingId)
  if (!ok) return null
  const rows = await db.insert(guests).values(input).returning()
  return rows[0] ?? null
}

type UpdateGuestInput = {
  weddingId: string
  guestId: string
  firstName: string
  lastName: string
  phone?: string
  email?: string
  ageBand: 'adult' | 'child'
  isPrimaryContact: boolean
  dietary?: string
  notes?: string
}

export const updateGuest = async ({
  weddingId,
  guestId,
  ...patch
}: UpdateGuestInput): Promise<boolean> => {
  const result = await db
    .update(guests)
    .set({ ...patch, updatedAt: new Date() })
    .where(and(eq(guests.id, guestId), eq(guests.weddingId, weddingId)))
    .returning({ id: guests.id })
  return result.length > 0
}

export const deleteGuest = async (weddingId: string, guestId: string): Promise<boolean> => {
  const result = await db
    .delete(guests)
    .where(and(eq(guests.id, guestId), eq(guests.weddingId, weddingId)))
    .returning({ id: guests.id })
  return result.length > 0
}

export const deleteGuestGroup = async (weddingId: string, groupId: string): Promise<boolean> => {
  // FK cascade removes the group's guests + rsvp (01 §7).
  const result = await db
    .delete(guestGroups)
    .where(and(eq(guestGroups.id, groupId), eq(guestGroups.weddingId, weddingId)))
    .returning({ id: guestGroups.id })
  return result.length > 0
}

type BulkGuest = Omit<AddGuestInput, 'weddingId' | 'guestGroupId'> & { groupLabel: string }

// Used by the import job: group rows by family label, create groups, bulk-insert guests in one txn.
export const bulkInsertGuests = async (
  weddingId: string,
  rows: BulkGuest[],
): Promise<{ groupsCreated: number; guestsCreated: number }> => {
  return withTransaction(async (tx) => {
    const groupIdByLabel = new Map<string, string>()
    let guestsCreated = 0
    for (const row of rows) {
      let groupId = groupIdByLabel.get(row.groupLabel)
      if (!groupId) {
        const inserted = await tx
          .insert(guestGroups)
          .values({ weddingId, label: row.groupLabel, invitationCode: newInvitationCode() })
          .returning({ id: guestGroups.id })
        groupId = inserted[0]?.id
        if (!groupId) throw new Error('bulkInsertGuests: group insert failed')
        groupIdByLabel.set(row.groupLabel, groupId)
      }
      await tx.insert(guests).values({
        weddingId,
        guestGroupId: groupId,
        firstName: row.firstName,
        lastName: row.lastName,
        phone: row.phone,
        email: row.email,
        ageBand: row.ageBand,
        isPrimaryContact: row.isPrimaryContact,
      })
      guestsCreated += 1
    }
    return { groupsCreated: groupIdByLabel.size, guestsCreated }
  })
}
