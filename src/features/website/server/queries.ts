import 'server-only'
import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { resolvePublicAccess } from '@/features/website/domain/access'
import { weddingPageSections } from '@/features/website/schema/wedding-page-sections'
import { weddingPages } from '@/features/website/schema/wedding-pages'
import { weddings } from '@/features/weddings/schema/weddings'
import { db } from '@/lib/db/client'
import { getOrSet } from '@/lib/redis/cache'
import { cacheKey } from '@/lib/redis/keys'

const sectionSchema = z.object({
  type: z.string(),
  content: z.record(z.string(), z.record(z.string(), z.unknown())).nullable(),
  mediaKey: z.string().nullable(),
})

const publicSiteSchema = z.discriminatedUnion('canRender', [
  z.object({ canRender: z.literal(false) }),
  z.object({
    canRender: z.literal(true),
    weddingId: z.string(),
    coupleNames: z.string(),
    slug: z.string(),
    eventDate: z.string().nullable(),
    isIndexable: z.boolean(),
    sections: z.array(sectionSchema),
  }),
])
export type PublicSite = z.infer<typeof publicSiteSchema>

const composePublicSite = async (slug: string): Promise<PublicSite> => {
  const [wedding] = await db
    .select({
      id: weddings.id,
      coupleNames: weddings.coupleNames,
      eventDate: weddings.eventDate,
      status: weddings.status,
      visibility: weddings.visibility,
    })
    .from(weddings)
    .where(eq(weddings.slug, slug))
    .limit(1)
  if (!wedding) return { canRender: false }

  const access = resolvePublicAccess(wedding)
  if (!access.canRender) return { canRender: false }

  const [page] = await db
    .select({ id: weddingPages.id })
    .from(weddingPages)
    .where(eq(weddingPages.weddingId, wedding.id))
    .limit(1)

  const sections = page
    ? await db
        .select({
          type: weddingPageSections.type,
          content: weddingPageSections.content,
          mediaKey: weddingPageSections.mediaKey,
        })
        .from(weddingPageSections)
        .where(
          and(
            eq(weddingPageSections.weddingPageId, page.id),
            eq(weddingPageSections.isVisible, true),
          ),
        )
        .orderBy(asc(weddingPageSections.sortOrder))
    : []

  return {
    canRender: true,
    weddingId: wedding.id,
    coupleNames: wedding.coupleNames,
    slug,
    eventDate: wedding.eventDate ? wedding.eventDate.toISOString() : null,
    isIndexable: access.isIndexable,
    sections: sections.map((s) => ({
      type: s.type,
      content: s.content ?? null,
      mediaKey: s.mediaKey,
    })),
  }
}

// Read-through cache:wedding-site:<slug> (TTL hours; invalidated on edit/publish, warmed on publish).
export const getPublicSite = (slug: string): Promise<PublicSite> =>
  getOrSet({
    key: cacheKey.weddingSite(slug),
    ttlSeconds: 3600,
    schema: publicSiteSchema,
    load: () => composePublicSite(slug),
  })

export type EditorSection = typeof weddingPageSections.$inferSelect

export const getEditorSite = async (weddingId: string): Promise<EditorSection[]> => {
  const [page] = await db
    .select({ id: weddingPages.id })
    .from(weddingPages)
    .where(eq(weddingPages.weddingId, weddingId))
    .limit(1)
  if (!page) return []
  return db
    .select()
    .from(weddingPageSections)
    .where(eq(weddingPageSections.weddingPageId, page.id))
    .orderBy(asc(weddingPageSections.sortOrder))
}
