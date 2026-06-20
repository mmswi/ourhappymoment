import 'server-only'
import { and, eq } from 'drizzle-orm'
import { slugify, withSuffix } from '@/features/weddings/domain/slug'
import { weddingMembers } from '@/features/weddings/schema/wedding-members'
import { weddings } from '@/features/weddings/schema/weddings'
import type { WeddingRow } from '@/features/weddings/types'
import type { MemberRole } from '@/lib/auth/rbac'
import { db, withTransaction } from '@/lib/db/client'
import { DatabaseError } from '@/lib/observability/errors'

// Best-effort unique slug. The DB unique index is the real guarantee; this avoids most collisions.
const ensureUniqueSlug = async (coupleNames: string): Promise<string> => {
  const base = slugify(coupleNames)
  for (let n = 1; n <= 50; n += 1) {
    const candidate = withSuffix(base, n)
    const existing = await db
      .select({ id: weddings.id })
      .from(weddings)
      .where(eq(weddings.slug, candidate))
      .limit(1)
    if (existing.length === 0) return candidate
  }
  // Extremely unlikely; fall back to a random suffix (still guarded by the unique index).
  return `${base}-${Math.random().toString(36).slice(2, 8)}`
}

type CreateWeddingInput = {
  createdBy: string
  coupleNames: string
  eventDate?: Date
  defaultLocale: 'ro' | 'en'
  role: MemberRole
}

// Atomic: the wedding AND the creator's wedding_members row commit together (08 §3).
export const createWedding = async ({
  createdBy,
  coupleNames,
  eventDate,
  defaultLocale,
  role,
}: CreateWeddingInput): Promise<WeddingRow> => {
  const slug = await ensureUniqueSlug(coupleNames)
  return withTransaction(async (tx) => {
    const inserted = await tx
      .insert(weddings)
      .values({ slug, coupleNames, eventDate, defaultLocale, createdBy })
      .returning()
    const wedding = inserted[0]
    if (!wedding) throw new DatabaseError('createWedding: insert returned no row')
    await tx.insert(weddingMembers).values({
      weddingId: wedding.id,
      userId: createdBy,
      role,
      invitedBy: createdBy,
    })
    return wedding
  })
}

type AddMemberInput = {
  weddingId: string
  userId: string
  role: MemberRole
  invitedBy: string
}

export const addMember = async ({
  weddingId,
  userId,
  role,
  invitedBy,
}: AddMemberInput): Promise<void> => {
  await db
    .insert(weddingMembers)
    .values({ weddingId, userId, role, invitedBy })
    .onConflictDoNothing({ target: [weddingMembers.weddingId, weddingMembers.userId] })
}

export const changeMemberRole = async (
  weddingId: string,
  userId: string,
  role: MemberRole,
): Promise<void> => {
  await db
    .update(weddingMembers)
    .set({ role })
    .where(and(eq(weddingMembers.weddingId, weddingId), eq(weddingMembers.userId, userId)))
}

export const removeMember = async (weddingId: string, userId: string): Promise<void> => {
  await db
    .delete(weddingMembers)
    .where(and(eq(weddingMembers.weddingId, weddingId), eq(weddingMembers.userId, userId)))
}
