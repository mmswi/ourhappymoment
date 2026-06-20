import { randomUUID } from 'node:crypto'

// Storage keys are ALWAYS built server-side (10 §2): <root>/<weddingId>/<domain>/<id>/<variant>.
// weddingId is the tenant fence inside the key — a leaked key can't address another wedding.
// The client never supplies a key or any path segment.

export type MediaDomain = 'photos' | 'videos' | 'vendor-docs' | 'exports'

// Whitelist-validate a single path segment (defense in depth). Server-generated segments are
// uuids / sanitized slugs / variant names, so a strict [A-Za-z0-9._-] set rejects traversal (..),
// slashes, control chars, and whitespace by construction.
export const isSafeKeySegment = (segment: string): boolean => {
  const hasTraversal = segment.includes('..')
  const isAllowedSet = /^[A-Za-z0-9._-]+$/.test(segment)
  return isAllowedSet && !hasTraversal
}

// Sanitize an original filename into a safe slug for the key. The original is kept in the DB
// `filename` column for display; the key never depends on raw client input.
export const sanitizeFilename = (filename: string): string => {
  const lastDot = filename.lastIndexOf('.')
  const hasExt = lastDot > 0
  const name = hasExt ? filename.slice(0, lastDot) : filename
  const ext = hasExt ? filename.slice(lastDot + 1) : ''
  const safeName = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/\.{2,}/g, '.') // collapse dot runs so ".." can never survive
    .replace(/^[.-]+|[.-]+$/g, '') // trim leading/trailing dots + dashes
    .slice(0, 80)
  const safeExt = ext.replace(/[^a-zA-Z0-9]+/g, '').slice(0, 10)
  const base = safeName.length > 0 ? safeName : 'file'
  return safeExt ? `${base}.${safeExt}` : base
}

type PhotoKeyInput = { weddingId: string; photoId: string; variant: string; ext: string }
export const photoKey = ({ weddingId, photoId, variant, ext }: PhotoKeyInput): string =>
  `gallery/${weddingId}/photos/${photoId}/${variant}.${ext}`

type VideoKeyInput = { weddingId: string; photoId: string; variant: string; ext: string }
export const videoKey = ({ weddingId, photoId, variant, ext }: VideoKeyInput): string =>
  `gallery/${weddingId}/videos/${photoId}/${variant}.${ext}`

type DocKeyInput = { weddingId: string; vendorId: string; documentId: string; filename: string }
export const vendorDocKey = ({ weddingId, vendorId, documentId, filename }: DocKeyInput): string =>
  `docs/${weddingId}/vendors/${vendorId}/${documentId}/${sanitizeFilename(filename)}`

export const exportKey = (weddingId: string, exportId: string): string =>
  `exports/${weddingId}/gallery/${exportId}.zip`

// Fresh id for a newly uploaded media object (the <id> segment).
export const newMediaId = (): string => randomUUID()
