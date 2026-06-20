import { createHmac, timingSafeEqual } from 'node:crypto'
import { serverEnv } from '@/lib/env'

// Stateless server-signed upload ticket (10 §3 — no Redis/schema). /sign returns it bound to
// {storageKey, weddingId, kind, principalId, exp}; /complete re-verifies so it can't be pointed at
// an arbitrary key. HMAC over the canonical payload.

export type UploadTicketClaims = {
  storageKey: string
  weddingId: string
  kind: string
  principalId: string
  exp: number // epoch ms
}

const encode = (claims: UploadTicketClaims): string =>
  Buffer.from(JSON.stringify(claims)).toString('base64url')

const sign = (encoded: string, secret: string): string =>
  createHmac('sha256', secret).update(encoded).digest('base64url')

export const createUploadTicket = (
  claims: UploadTicketClaims,
  secret: string = serverEnv.SESSION_SECRET,
): string => {
  const encoded = encode(claims)
  return `${encoded}.${sign(encoded, secret)}`
}

export const verifyUploadTicket = (
  ticket: string,
  expected: Omit<UploadTicketClaims, 'exp'>,
  secret: string = serverEnv.SESSION_SECRET,
): boolean => {
  const [encoded, signature] = ticket.split('.')
  if (!encoded || !signature) return false

  const expectedSig = sign(encoded, secret)
  const sigBuf = Buffer.from(signature)
  const expectedBuf = Buffer.from(expectedSig)
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) return false

  let claims: UploadTicketClaims
  try {
    claims = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as UploadTicketClaims
  } catch {
    return false
  }

  const notExpired = claims.exp > Date.now()
  const keyMatches = claims.storageKey === expected.storageKey
  const weddingMatches = claims.weddingId === expected.weddingId
  const kindMatches = claims.kind === expected.kind
  const principalMatches = claims.principalId === expected.principalId
  return notExpired && keyMatches && weddingMatches && kindMatches && principalMatches
}
