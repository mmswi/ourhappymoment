import 'server-only'
import { and, eq, sql } from 'drizzle-orm'
import { weddingPageSections } from '@/features/website/schema/wedding-page-sections'
import { weddingPages } from '@/features/website/schema/wedding-pages'
import type { LocalizedContent, SectionType } from '@/features/website/validation'
import { weddings } from '@/features/weddings/schema/weddings'
import { db, withTransaction } from '@/lib/db/client'

const STARTER_SECTIONS: SectionType[] = [
  'hero',
  'story',
  'event_details',
  'dress_code',
  'faq',
  'contact',
]

export const ensurePage = async (weddingId: string): Promise<string> => {
  const existing = await db
    .select({ id: weddingPages.id })
    .from(weddingPages)
    .where(eq(weddingPages.weddingId, weddingId))
    .limit(1)
  if (existing[0]) return existing[0].id
  const inserted = await db
    .insert(weddingPages)
    .values({ weddingId })
    .returning({ id: weddingPages.id })
  const id = inserted[0]?.id
  if (!id) throw new Error('ensurePage: insert returned no row')
  return id
}

// Seed a default page + starter sections (called from the wedding.created handler). Idempotent.
export const seedDefaultSite = async (weddingId: string): Promise<void> => {
  const pageId = await ensurePage(weddingId)
  await withTransaction(async (tx) => {
    for (let i = 0; i < STARTER_SECTIONS.length; i += 1) {
      const type = STARTER_SECTIONS[i] as SectionType
      await tx
        .insert(weddingPageSections)
        .values({
          weddingId,
          weddingPageId: pageId,
          type,
          sortOrder: i,
          isVisible: type === 'hero', // only hero visible by default until the couple fills sections
          content: { ro: {}, en: {} },
        })
        .onConflictDoNothing({
          target: [weddingPageSections.weddingPageId, weddingPageSections.type],
        })
    }
  })
}

type UpsertSectionInput = {
  weddingId: string
  type: SectionType
  isVisible: boolean
  content: LocalizedContent
}

export const upsertSection = async ({
  weddingId,
  type,
  isVisible,
  content,
}: UpsertSectionInput): Promise<void> => {
  const pageId = await ensurePage(weddingId)
  const maxOrder = await db
    .select({ max: sql<number>`coalesce(max(${weddingPageSections.sortOrder}), -1)::int` })
    .from(weddingPageSections)
    .where(eq(weddingPageSections.weddingPageId, pageId))
  await db
    .insert(weddingPageSections)
    .values({
      weddingId,
      weddingPageId: pageId,
      type,
      isVisible,
      content,
      sortOrder: (maxOrder[0]?.max ?? -1) + 1,
    })
    .onConflictDoUpdate({
      target: [weddingPageSections.weddingPageId, weddingPageSections.type],
      set: { isVisible, content, updatedAt: new Date() },
    })
}

export const reorderSections = async (weddingId: string, orderedIds: string[]): Promise<void> => {
  await withTransaction(async (tx) => {
    for (let i = 0; i < orderedIds.length; i += 1) {
      await tx
        .update(weddingPageSections)
        .set({ sortOrder: i, updatedAt: new Date() })
        .where(
          and(
            eq(weddingPageSections.id, orderedIds[i] as string),
            eq(weddingPageSections.weddingId, weddingId),
          ),
        )
    }
  })
}

export const publishSite = async (weddingId: string): Promise<void> => {
  await withTransaction(async (tx) => {
    await tx
      .update(weddings)
      .set({ status: 'published', updatedAt: new Date() })
      .where(eq(weddings.id, weddingId))
    await ensurePage(weddingId)
    await tx
      .update(weddingPages)
      .set({ publishedAt: new Date(), updatedAt: new Date() })
      .where(eq(weddingPages.weddingId, weddingId))
  })
}
