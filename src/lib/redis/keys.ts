// Single source for Redis key strings + parallel Next.js cache tags (00 §5).
// No raw key strings anywhere else. Pure module (no ioredis import) so it's cheap to import.

export const NAMESPACE = 'ourhappymoment'

const ns = (...parts: (string | number)[]): string => [NAMESPACE, ...parts].join(':')

// Redis cache keys (every key gets a TTL at the call site).
export const cacheKey = {
  weddingSite: (slug: string) => ns('cache', 'wedding-site', slug),
  rsvpStats: (weddingId: string) => ns('cache', 'rsvp-stats', weddingId),
  menuSummary: (weddingId: string) => ns('cache', 'menu-summary', weddingId),
  analytics: (weddingId: string, metric: string) => ns('cache', 'analytics', weddingId, metric),
  timeline: (weddingId: string) => ns('cache', 'timeline', weddingId),
  registry: (weddingId: string) => ns('cache', 'registry', weddingId),
  galleryFeed: (weddingId: string) => ns('cache', 'gallery-feed', weddingId),
  saveTheDate: (slug: string) => ns('cache', 'save-the-date', slug),
  crmRevenue: (organizationId: string) => ns('cache', 'crm-revenue', organizationId),
  crmCalendar: (organizationId: string) => ns('cache', 'crm-calendar', organizationId),
} as const

// Parallel Next.js revalidateTag tags — same scopes, so RSC fetch cache + Redis invalidate together.
export const cacheTag = {
  weddingSite: (slug: string) => `wedding-site:${slug}`,
  rsvpStats: (weddingId: string) => `rsvp-stats:${weddingId}`,
  menuSummary: (weddingId: string) => `menu-summary:${weddingId}`,
  analytics: (weddingId: string, metric: string) => `analytics:${weddingId}:${metric}`,
  timeline: (weddingId: string) => `timeline:${weddingId}`,
  registry: (weddingId: string) => `registry:${weddingId}`,
  galleryFeed: (weddingId: string) => `gallery-feed:${weddingId}`,
  saveTheDate: (slug: string) => `save-the-date:${slug}`,
  crmRevenue: (organizationId: string) => `crm-revenue:${organizationId}`,
  crmCalendar: (organizationId: string) => `crm-calendar:${organizationId}`,
} as const

export const sessionKey = (sessionId: string): string => ns('session', sessionId)
export const guestSessionKey = (sessionId: string): string => ns('guestsession', sessionId)
export const rateLimitKey = (action: string, key: string): string => ns('ratelimit', action, key)
export const lockKey = (resource: string): string => ns('lock', resource)
