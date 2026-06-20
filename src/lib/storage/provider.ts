// Vendor-agnostic object-storage contract (D4: Cloudflare R2). Feature code depends on this
// interface, NEVER the SDK. The R2 adapter (via @aws-sdk/client-s3) lands with 25/21 — see
// memory/build-progress (10 partial). Two roots: public (approved gallery media via next/image),
// private (documents, exports, pending/rejected media via short-lived signed GET only).

export type SignedUpload = {
  url: string
  fields?: Record<string, string>
  storageKey: string
  expiresAt: Date
}

export type SignedUploadInput = {
  storageKey: string
  contentType: string
  maxSizeBytes: number
}

export type PutObjectInput = {
  storageKey: string
  body: ReadableStream | Uint8Array | string
  contentType: string
  cacheControl?: string
}

export type StorageProvider = {
  createSignedUpload: (input: SignedUploadInput) => Promise<SignedUpload>
  headObject: (storageKey: string) => Promise<{ size: number; contentType: string } | null>
  getObjectStream: (storageKey: string) => Promise<ReadableStream>
  putObject: (input: PutObjectInput) => Promise<void>
  deleteObject: (storageKey: string) => Promise<void>
  createSignedDownload: (storageKey: string, ttlSeconds: number) => Promise<string>
  publicUrl: (storageKey: string) => string
}
