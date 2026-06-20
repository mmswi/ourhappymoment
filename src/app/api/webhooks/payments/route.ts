// Inert placeholder until D8 (payments rail) is decided. Returns 501; signature verification +
// idempotent contribution confirmation are future work (see 27 / lib/payments/provider.ts).
export const POST = async (): Promise<Response> =>
  Response.json({ ok: false, error: { kind: 'not_implemented' } }, { status: 501 })
