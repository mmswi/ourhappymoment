// Migration + Drizzle-client composition point. NOT an import barrel: feature/app code imports
// tables from their source module (e.g. @/features/guests/schema/guests), never from here.
// This file only assembles the `schema` object that the Drizzle client and drizzle-kit consume.
// It grows by one import line as each feature's tables land.
import { accommodations } from '@/features/accommodation/schema/accommodations'
import { roomAssignments } from '@/features/accommodation/schema/room-assignments'
import { rooms } from '@/features/accommodation/schema/rooms'
import { magicLinks } from '@/features/accounts/schema/magic-links'
import { users } from '@/features/accounts/schema/users'
import { aiGenerations } from '@/features/ai/schema/ai-generations'
import { attendancePredictions } from '@/features/ai-prediction/schema/attendance-predictions'
import { budgetCategories } from '@/features/budget/schema/budget-categories'
import { budgetItems } from '@/features/budget/schema/budget-items'
import { crmClients } from '@/features/crm/schema/crm-clients'
import { crmNotes } from '@/features/crm/schema/crm-notes'
import { crmTasks } from '@/features/crm/schema/crm-tasks'
import { orgVendorDirectory } from '@/features/crm/schema/org-vendor-directory'
import { organizationMembers } from '@/features/crm/schema/organization-members'
import { organizations } from '@/features/crm/schema/organizations'
import { galleryExports } from '@/features/gallery/schema/gallery-exports'
import { gallerySettings } from '@/features/gallery/schema/gallery-settings'
import { photos } from '@/features/gallery/schema/photos'
import { guestGroups } from '@/features/guests/schema/guest-groups'
import { guests } from '@/features/guests/schema/guests'
import { campaigns } from '@/features/invitations/schema/campaigns'
import { reminderRules } from '@/features/invitations/schema/reminder-rules'
import { menus } from '@/features/menu/schema/menus'
import { messageTemplates } from '@/features/messaging/schema/message-templates'
import { messages } from '@/features/messaging/schema/messages'
import { registryContributions } from '@/features/registry/schema/registry-contributions'
import { registryItems } from '@/features/registry/schema/registry-items'
import { rsvps } from '@/features/rsvp/schema/rsvps'
import { tables } from '@/features/tables/schema/tables'
import { timelineEvents } from '@/features/timeline/schema/timeline-events'
import { vendorDocuments } from '@/features/vendors/schema/vendor-documents'
import { vendorPayments } from '@/features/vendors/schema/vendor-payments'
import { vendors } from '@/features/vendors/schema/vendors'
import { savedVenues } from '@/features/venue-discovery/schema/saved-venues'
import { venues } from '@/features/venue-discovery/schema/venues'
import { weddingPageSections } from '@/features/website/schema/wedding-page-sections'
import { weddingPages } from '@/features/website/schema/wedding-pages'
import { weddingMembers } from '@/features/weddings/schema/wedding-members'
import { weddings } from '@/features/weddings/schema/weddings'

export const schema = {
  users,
  magicLinks,
  weddings,
  weddingMembers,
  guestGroups,
  guests,
  rsvps,
  tables,
  vendors,
  vendorPayments,
  vendorDocuments,
  accommodations,
  rooms,
  roomAssignments,
  timelineEvents,
  budgetCategories,
  budgetItems,
  photos,
  gallerySettings,
  galleryExports,
  registryItems,
  registryContributions,
  venues,
  savedVenues,
  menus,
  messageTemplates,
  messages,
  weddingPages,
  weddingPageSections,
  campaigns,
  reminderRules,
  aiGenerations,
  attendancePredictions,
  organizations,
  organizationMembers,
  crmClients,
  crmTasks,
  crmNotes,
  orgVendorDirectory,
}
