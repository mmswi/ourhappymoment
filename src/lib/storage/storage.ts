import 'server-only'
import { serverEnv } from '@/lib/env'
import type { StorageProvider } from '@/lib/storage/provider'

// Factory for the configured StorageProvider. publicUrl works from R2_PUBLIC_BASE_URL whenever set;
// byte operations require full R2 credentials.
//
// TODO(10/review): implement the real R2 adapter (@aws-sdk/client-s3 + s3-request-presigner) — lands
// with 25 (photo feed) / 21 (vendor docs), which own the photos/vendor_documents/gallery_exports
// tables this storage writes back to. Until then byte ops throw a clear, non-leaky error.

const isStorageConfigured = (): boolean =>
  Boolean(
    serverEnv.R2_ACCOUNT_ID &&
      serverEnv.R2_ACCESS_KEY_ID &&
      serverEnv.R2_SECRET_ACCESS_KEY &&
      serverEnv.R2_BUCKET_PRIVATE &&
      serverEnv.R2_BUCKET_PUBLIC,
  )

const notConfigured = (): never => {
  throw new Error('storage_not_configured')
}

const stubProvider: StorageProvider = {
  createSignedUpload: async () => notConfigured(),
  headObject: async () => notConfigured(),
  getObjectStream: async () => notConfigured(),
  putObject: async () => notConfigured(),
  deleteObject: async () => notConfigured(),
  createSignedDownload: async () => notConfigured(),
  publicUrl: (storageKey: string) => {
    const base = serverEnv.R2_PUBLIC_BASE_URL
    if (!base) return notConfigured()
    return `${base.replace(/\/$/, '')}/${storageKey}`
  },
}

export const getStorage = (): StorageProvider => {
  if (!isStorageConfigured()) return stubProvider
  // TODO(10): return r2Provider once the R2 adapter is implemented (with 25/21).
  return stubProvider
}
