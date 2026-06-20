import { z } from 'zod'

// Central registry: event name → Zod payload schema (00 §4). Emitting an unregistered/mistyped
// event is a compile error (see emit.ts). Every wedding-scoped payload carries weddingId; org/CRM
// events carry organizationId (the two bridge events carry both).

const id = () => z.uuid()
const rsvpStatus = z.enum(['pending', 'confirmed', 'declined'])

// Wedding-scoped base (most events).
const wedding = z.object({ weddingId: id() })
const org = z.object({ organizationId: id() })

export const eventRegistry = {
  // weddings / membership
  'wedding.created': z.object({ weddingId: id(), createdBy: id() }),
  'wedding.published': z.object({ weddingId: id(), slug: z.string() }),
  'member.invited': z.object({
    weddingId: id(),
    email: z.email(),
    role: z.enum(['newlywed', 'planner']),
  }),
  // guests
  'guest.imported': z.object({ weddingId: id(), count: z.number().int().nonnegative() }),
  'guest.added': z.object({ weddingId: id(), guestId: id() }),
  'guest.updated': z.object({ weddingId: id(), guestId: id() }),
  'guest.invited': z.object({ weddingId: id(), guestGroupId: id() }),
  'invitation.sent': z.object({
    weddingId: id(),
    guestGroupId: id(),
    channel: z.enum(['whatsapp', 'email']),
  }),
  // magic links
  'magiclink.issued': z.object({
    weddingId: id(),
    guestId: id(),
    purpose: z.enum(['rsvp', 'gallery', 'info', 'all']),
  }),
  'magiclink.verified': z.object({ weddingId: id(), guestId: id() }),
  // rsvp
  'rsvp.submitted': z.object({ weddingId: id(), guestGroupId: id(), status: rsvpStatus }),
  'rsvp.updated': z.object({ weddingId: id(), guestGroupId: id(), status: rsvpStatus }),
  // reminders / campaigns
  'reminder.scheduled': z.object({ weddingId: id(), ruleId: id() }),
  'reminder.due': z.object({ weddingId: id(), ruleId: id() }),
  'reminder.sent': z.object({ weddingId: id(), campaignId: id() }),
  'savethedate.sent': z.object({ weddingId: id(), campaignId: id() }),
  // gallery
  'photo.uploaded': z.object({ weddingId: id(), photoId: id() }),
  'photo.approved': z.object({ weddingId: id(), photoId: id() }),
  'photo.rejected': z.object({ weddingId: id(), photoId: id() }),
  'gallery.export_requested': z.object({ weddingId: id(), exportId: id() }),
  'gallery.export_ready': z.object({ weddingId: id(), exportId: id() }),
  // vendors / budget
  'vendor.payment_recorded': z.object({ weddingId: id(), vendorId: id(), paymentId: id() }),
  'vendor.document_uploaded': z.object({ weddingId: id(), vendorId: id(), documentId: id() }),
  'budget.updated': wedding,
  // accommodation
  'accommodation.assigned': z.object({ weddingId: id(), assignmentId: id() }),
  // registry
  'registry.contribution_received': z.object({
    weddingId: id(),
    itemId: id(),
    contributionId: id(),
  }),
  // ai
  'ai.generation_requested': z.object({ weddingId: id(), generationId: id() }),
  'ai.generation_completed': z.object({ weddingId: id(), generationId: id() }),
  // analytics
  'analytics.rollup_due': wedding,
  // org / crm (org-scoped)
  'org.created': z.object({ organizationId: id(), ownerUserId: id() }),
  'org.member_invited': z.object({
    organizationId: id(),
    email: z.email(),
    role: z.enum(['owner', 'member']),
  }),
  'crm.client_created': z.object({ organizationId: id(), clientId: id() }),
  'crm.client_updated': z.object({ organizationId: id(), clientId: id() }),
  'crm.task_created': z.object({ organizationId: id(), taskId: id() }),
  'crm.task_updated': z.object({ organizationId: id(), taskId: id() }),
  'crm.note_added': z.object({ organizationId: id(), noteId: id() }),
  'crm.revenue_recorded': z.object({ organizationId: id(), amountMinor: z.number().int() }),
  // bridge events carry both ids
  'crm.wedding_linked': org.extend({ weddingId: id() }),
  'crm.vendor_copied': org.extend({ weddingId: id(), vendorId: id() }),
} as const

export type EventName = keyof typeof eventRegistry
export type EventPayload<N extends EventName> = z.infer<(typeof eventRegistry)[N]>
