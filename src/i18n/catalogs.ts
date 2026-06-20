import type { Locale } from '@/i18n/config'
import accommodationEn from '@/i18n/messages/en/accommodation.json'
import accountsEn from '@/i18n/messages/en/accounts.json'
import aiEn from '@/i18n/messages/en/ai.json'
import analyticsEn from '@/i18n/messages/en/analytics.json'
import budgetEn from '@/i18n/messages/en/budget.json'
import commonEn from '@/i18n/messages/en/common.json'
import crmEn from '@/i18n/messages/en/crm.json'
import errorsEn from '@/i18n/messages/en/errors.json'
import galleryEn from '@/i18n/messages/en/gallery.json'
import guestsEn from '@/i18n/messages/en/guests.json'
import invitationsEn from '@/i18n/messages/en/invitations.json'
import menuEn from '@/i18n/messages/en/menu.json'
import predictionEn from '@/i18n/messages/en/prediction.json'
import registryEn from '@/i18n/messages/en/registry.json'
import rsvpEn from '@/i18n/messages/en/rsvp.json'
import saveTheDateEn from '@/i18n/messages/en/save-the-date.json'
import tablesEn from '@/i18n/messages/en/tables.json'
import timelineEn from '@/i18n/messages/en/timeline.json'
import vendorsEn from '@/i18n/messages/en/vendors.json'
import venuesEn from '@/i18n/messages/en/venues.json'
import websiteEn from '@/i18n/messages/en/website.json'
import accommodationRo from '@/i18n/messages/ro/accommodation.json'
import accountsRo from '@/i18n/messages/ro/accounts.json'
import aiRo from '@/i18n/messages/ro/ai.json'
import analyticsRo from '@/i18n/messages/ro/analytics.json'
import budgetRo from '@/i18n/messages/ro/budget.json'
import commonRo from '@/i18n/messages/ro/common.json'
import crmRo from '@/i18n/messages/ro/crm.json'
import errorsRo from '@/i18n/messages/ro/errors.json'
import galleryRo from '@/i18n/messages/ro/gallery.json'
import guestsRo from '@/i18n/messages/ro/guests.json'
import invitationsRo from '@/i18n/messages/ro/invitations.json'
import menuRo from '@/i18n/messages/ro/menu.json'
import predictionRo from '@/i18n/messages/ro/prediction.json'
import registryRo from '@/i18n/messages/ro/registry.json'
import rsvpRo from '@/i18n/messages/ro/rsvp.json'
import saveTheDateRo from '@/i18n/messages/ro/save-the-date.json'
import tablesRo from '@/i18n/messages/ro/tables.json'
import timelineRo from '@/i18n/messages/ro/timeline.json'
import vendorsRo from '@/i18n/messages/ro/vendors.json'
import venuesRo from '@/i18n/messages/ro/venues.json'
import websiteRo from '@/i18n/messages/ro/website.json'

// Catalog composition (like lib/db/schema — not a barrel). Add one import + entry per namespace as
// features land. Held server-side; client islands receive only the slice they need (see client.ts).
export type Namespace =
  | 'common'
  | 'errors'
  | 'accounts'
  | 'guests'
  | 'rsvp'
  | 'menu'
  | 'website'
  | 'invitations'
  | 'tables'
  | 'vendors'
  | 'accommodation'
  | 'timeline'
  | 'budget'
  | 'gallery'
  | 'saveTheDate'
  | 'registry'
  | 'venues'
  | 'analytics'
  | 'ai'
  | 'prediction'
  | 'crm'

type Catalog = Record<string, string>

const RO: Record<Namespace, Catalog> = {
  common: commonRo,
  errors: errorsRo,
  accounts: accountsRo,
  guests: guestsRo,
  rsvp: rsvpRo,
  menu: menuRo,
  website: websiteRo,
  invitations: invitationsRo,
  tables: tablesRo,
  vendors: vendorsRo,
  accommodation: accommodationRo,
  timeline: timelineRo,
  budget: budgetRo,
  gallery: galleryRo,
  saveTheDate: saveTheDateRo,
  registry: registryRo,
  venues: venuesRo,
  analytics: analyticsRo,
  ai: aiRo,
  prediction: predictionRo,
  crm: crmRo,
}
const EN: Record<Namespace, Catalog> = {
  common: commonEn,
  errors: errorsEn,
  accounts: accountsEn,
  guests: guestsEn,
  rsvp: rsvpEn,
  menu: menuEn,
  website: websiteEn,
  invitations: invitationsEn,
  tables: tablesEn,
  vendors: vendorsEn,
  accommodation: accommodationEn,
  timeline: timelineEn,
  budget: budgetEn,
  gallery: galleryEn,
  saveTheDate: saveTheDateEn,
  registry: registryEn,
  venues: venuesEn,
  analytics: analyticsEn,
  ai: aiEn,
  prediction: predictionEn,
  crm: crmEn,
}

export const CATALOGS: Record<'ro' | 'en', Record<Namespace, Catalog>> = { ro: RO, en: EN }

// Build a flat full-key map for the requested namespaces, ro as the fallback for any missing key.
export const buildMessages = (namespaces: Namespace[], locale: Locale): Record<string, string> => {
  const base = locale === 'en' ? EN : RO
  const messages: Record<string, string> = {}
  for (const ns of namespaces) {
    const fallback = RO[ns]
    const active = base[ns]
    for (const [key, value] of Object.entries(fallback)) {
      messages[`${ns}.${key}`] = active[key] ?? value
    }
  }
  return messages
}
