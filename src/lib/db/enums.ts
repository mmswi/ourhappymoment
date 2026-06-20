import { pgEnum } from 'drizzle-orm/pg-core'

// Single source for the shared enums in 00-conventions-and-registry §7.
// Define once here; tables import the enum they need so each type exists once in the DB.
// Add values, never rename (they are persisted).

export const localeEnum = pgEnum('locale', ['ro', 'en', 'de', 'it', 'fr'])
export const weddingStatusEnum = pgEnum('wedding_status', ['draft', 'published', 'archived'])
export const memberRoleEnum = pgEnum('member_role', ['newlywed', 'planner'])
export const rsvpStatusEnum = pgEnum('rsvp_status', ['pending', 'confirmed', 'declined'])
export const ageBandEnum = pgEnum('age_band', ['adult', 'child'])
export const menuKindEnum = pgEnum('menu_kind', [
  'standard',
  'vegetarian',
  'vegan',
  'child',
  'custom',
])
export const tableShapeEnum = pgEnum('table_shape', ['round', 'rectangle', 'custom'])
export const tableKindEnum = pgEnum('table_kind', ['regular', 'couple', 'vip'])
export const vendorCategoryEnum = pgEnum('vendor_category', [
  'photography',
  'videography',
  'dj_band',
  'photo_booth',
  'sweet_corner',
  'candy_bar',
  'flowers',
  'decor',
  'hotel',
  'airbnb',
  'transportation',
  'fireworks',
  'cake',
  'planner',
  'makeup',
  'hair',
  'other',
])
export const paymentKindEnum = pgEnum('payment_kind', ['advance', 'installment', 'final'])
export const paymentStatusEnum = pgEnum('payment_status', ['planned', 'paid', 'overdue'])
export const accommodationTypeEnum = pgEnum('accommodation_type', [
  'hotel',
  'airbnb',
  'guest_house',
  'apartment',
])
export const mediaTypeEnum = pgEnum('media_type', ['photo', 'video'])
export const moderationStatusEnum = pgEnum('moderation_status', ['pending', 'approved', 'rejected'])
export const timelineKindEnum = pgEnum('timeline_kind', [
  'ceremony',
  'welcome_drinks',
  'dinner',
  'first_dance',
  'cake',
  'bouquet_toss',
  'custom',
])
export const channelEnum = pgEnum('channel', ['whatsapp', 'email'])
export const campaignTypeEnum = pgEnum('campaign_type', [
  'save_the_date',
  'invitation',
  'reminder',
  'custom',
])
export const messageStatusEnum = pgEnum('message_status', [
  'queued',
  'sent',
  'delivered',
  'failed',
  'bounced',
])
export const registryKindEnum = pgEnum('registry_kind', ['cash', 'gift', 'honeymoon_fund'])
export const registryItemStatusEnum = pgEnum('registry_item_status', [
  'active',
  'hidden',
  'archived',
])
export const registryContributionStatusEnum = pgEnum('registry_contribution_status', [
  'pending',
  'confirmed',
  'cancelled',
])
export const venueTypeEnum = pgEnum('venue_type', [
  'restaurant',
  'wedding_venue',
  'event_hall',
  'garden',
  'hotel',
])
export const venuePriceBandEnum = pgEnum('venue_price_band', [
  'budget',
  'moderate',
  'premium',
  'luxury',
])
export const pageTemplateEnum = pgEnum('page_template', ['classic', 'modern', 'minimal', 'floral'])
export const pageSectionTypeEnum = pgEnum('page_section_type', [
  'hero',
  'story',
  'countdown',
  'event_details',
  'schedule',
  'dress_code',
  'gifts',
  'accommodation',
  'faq',
  'contact',
])
export const roomAssignmentStatusEnum = pgEnum('room_assignment_status', [
  'planned',
  'confirmed',
  'cancelled',
])
export const galleryModerationModeEnum = pgEnum('gallery_moderation_mode', ['auto', 'manual'])
export const timelineVisibilityEnum = pgEnum('timeline_visibility', ['public', 'planner_only'])
export const vendorDocumentKindEnum = pgEnum('vendor_document_kind', [
  'contract',
  'invoice',
  'receipt',
])
export const aiGenerationKindEnum = pgEnum('ai_generation_kind', [
  'invitation_text',
  'story',
  'rsvp_questions',
  'website_copy',
  'faq',
  'reminder_message',
])
export const aiGenerationStatusEnum = pgEnum('ai_generation_status', [
  'queued',
  'generating',
  'ready',
  'applied',
  'failed',
])
export const orgRoleEnum = pgEnum('org_role', ['owner', 'member'])
export const crmClientStatusEnum = pgEnum('crm_client_status', ['lead', 'active', 'closed'])
export const crmTaskStatusEnum = pgEnum('crm_task_status', ['todo', 'in_progress', 'done'])

// magic_links.purpose (00 §3 — not in the §7 shared-enum list, but a fixed set; owned by 07).
export const magicLinkPurposeEnum = pgEnum('magic_link_purpose', ['rsvp', 'gallery', 'info', 'all'])
