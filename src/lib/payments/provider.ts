// Payment rail interface (D8 DEFERRED). MVP records intent only — NO adapter is wired and
// /api/webhooks/payments is inert. Feature code depends on this interface; an adapter (Stripe/
// Revolut/bank rail), worker-only, lands when D8 resolves.
export type PaymentIntent = { contributionId: string; amountMinor: number; currency: string }

export type PaymentProvider = {
  createIntent: (input: PaymentIntent) => Promise<{ providerRef: string; redirectUrl?: string }>
  verifyWebhook: (
    raw: string,
    signature: string,
  ) => Promise<{ contributionId: string; succeeded: boolean }>
}
