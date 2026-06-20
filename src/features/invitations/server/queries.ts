import 'server-only'
import { and, eq } from 'drizzle-orm'
import { guestGroups } from '@/features/guests/schema/guest-groups'
import { guests } from '@/features/guests/schema/guests'
import { campaigns } from '@/features/invitations/schema/campaigns'
import { reminderRules } from '@/features/invitations/schema/reminder-rules'
import type { Audience } from '@/features/invitations/validation'
import { messages } from '@/features/messaging/schema/messages'
import { rsvps } from '@/features/rsvp/schema/rsvps'
import { weddings } from '@/features/weddings/schema/weddings'
import { db } from '@/lib/db/client'

export type Recipient = {
  groupId: string
  guestId: string
  firstName: string
  email: string | null
  phone: string | null
  locale: string
}

// Resolve a stored audience filter into a concrete recipient set (one primary contact per group).
export const resolveAudience = async (
  weddingId: string,
  audience: Audience,
): Promise<Recipient[]> => {
  const [wedding] = await db
    .select({ locale: weddings.defaultLocale })
    .from(weddings)
    .where(eq(weddings.id, weddingId))
    .limit(1)
  const locale = wedding?.locale ?? 'ro'

  const groups = await db
    .select({ id: guestGroups.id, status: rsvps.status })
    .from(guestGroups)
    .leftJoin(rsvps, eq(rsvps.guestGroupId, guestGroups.id))
    .where(eq(guestGroups.weddingId, weddingId))

  const matchesScope = (status: string | null): boolean => {
    if (audience.scope === 'all') return true
    if (audience.scope === 'confirmed') return status === 'confirmed'
    return status === null || status === 'pending' // pending (incl. no rsvp row)
  }
  const targetGroupIds = new Set(groups.filter((g) => matchesScope(g.status)).map((g) => g.id))

  const guestRows = await db
    .select({
      id: guests.id,
      guestGroupId: guests.guestGroupId,
      firstName: guests.firstName,
      email: guests.email,
      phone: guests.phone,
      isPrimaryContact: guests.isPrimaryContact,
    })
    .from(guests)
    .where(eq(guests.weddingId, weddingId))

  const primaryByGroup = new Map<string, Recipient>()
  for (const guest of guestRows) {
    if (!targetGroupIds.has(guest.guestGroupId)) continue
    const existing = primaryByGroup.get(guest.guestGroupId)
    // Prefer the primary contact; otherwise the first guest seen.
    if (!existing || guest.isPrimaryContact) {
      primaryByGroup.set(guest.guestGroupId, {
        groupId: guest.guestGroupId,
        guestId: guest.id,
        firstName: guest.firstName,
        email: guest.email,
        phone: guest.phone,
        locale,
      })
    }
  }
  return [...primaryByGroup.values()]
}

export const listCampaigns = (weddingId: string) =>
  db.select().from(campaigns).where(eq(campaigns.weddingId, weddingId))

export const listReminderRules = (weddingId: string) =>
  db.select().from(reminderRules).where(eq(reminderRules.weddingId, weddingId))

export const getDeliveryStatus = (weddingId: string, campaignId: string) =>
  db
    .select({
      id: messages.id,
      guestGroupId: messages.guestGroupId,
      channel: messages.channel,
      status: messages.status,
    })
    .from(messages)
    .where(and(eq(messages.weddingId, weddingId), eq(messages.campaignId, campaignId)))
