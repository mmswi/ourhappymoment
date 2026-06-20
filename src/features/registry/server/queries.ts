import 'server-only'
import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { progressPercent } from '@/features/registry/domain/progress'
import { registryItems } from '@/features/registry/schema/registry-items'
import { db } from '@/lib/db/client'
import { getOrSet } from '@/lib/redis/cache'
import { cacheKey } from '@/lib/redis/keys'

export type RegistryItemRow = typeof registryItems.$inferSelect

export const listRegistryItems = (weddingId: string, includeHidden = false) =>
  db
    .select()
    .from(registryItems)
    .where(
      includeHidden
        ? eq(registryItems.weddingId, weddingId)
        : and(eq(registryItems.weddingId, weddingId), eq(registryItems.status, 'active')),
    )
    .orderBy(asc(registryItems.sortOrder))

export type RegistrySiteItem = {
  id: string
  kind: string
  title: string
  description: string | null
  targetMinor: number | null
  receivedMinor: number
  progress: number
  url: string | null
}

const registrySiteSchema = z.array(
  z.object({
    id: z.string(),
    kind: z.string(),
    title: z.string(),
    description: z.string().nullable(),
    targetMinor: z.number().nullable(),
    receivedMinor: z.number(),
    progress: z.number(),
    url: z.string().nullable(),
  }),
)

// Cached public registry payload (18 links here / guest page reads it).
export const getRegistryForSite = (weddingId: string): Promise<RegistrySiteItem[]> =>
  getOrSet({
    key: cacheKey.registry(weddingId),
    ttlSeconds: 3600,
    schema: registrySiteSchema,
    load: async () => {
      const items = await listRegistryItems(weddingId, false)
      return items.map((i) => ({
        id: i.id,
        kind: i.kind,
        title: i.title,
        description: i.description,
        targetMinor: i.targetMinor,
        receivedMinor: i.receivedMinor,
        progress: progressPercent(i.receivedMinor, i.targetMinor),
        url: i.url,
      }))
    },
  })
