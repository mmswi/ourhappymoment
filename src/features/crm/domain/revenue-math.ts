// Agency revenue math (32). Integer minor units only — never floats. outstanding = contracted −
// collected. Single currency per org (MVP); never sum across differing currencies.
export type ClientRevenue = {
  contractValueMinor: number
  collectedMinor: number
  currency: string
}

export type RevenueTotals = {
  contractedMinor: number
  collectedMinor: number
  outstandingMinor: number
}

export const clientOutstanding = (contractValueMinor: number, collectedMinor: number): number =>
  contractValueMinor - collectedMinor

// Agency totals for the org's operating currency. Clients in another currency are excluded (a guard;
// MVP is single-currency) — the caller passes the org currency.
export const summarizeRevenue = (clients: ClientRevenue[], currency: string): RevenueTotals => {
  const inCurrency = clients.filter((c) => c.currency === currency)
  const contractedMinor = inCurrency.reduce((s, c) => s + c.contractValueMinor, 0)
  const collectedMinor = inCurrency.reduce((s, c) => s + c.collectedMinor, 0)
  return { contractedMinor, collectedMinor, outstandingMinor: contractedMinor - collectedMinor }
}
