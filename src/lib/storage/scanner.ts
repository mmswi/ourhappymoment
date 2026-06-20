// Malware-scan step (D11 OPEN — ClamAV vs hosted). The step EXISTS in the pipeline now so wiring a
// real scanner later is one adapter, not a re-architecture. No-op returns 'clean' for now.
export type ScanResult = 'clean' | 'infected' | 'unknown'

export type MalwareScanner = {
  scan: (storageKey: string) => Promise<ScanResult>
}

// TODO(review): replace with a real scanner adapter when D11 resolves (the call site stays).
export const noopScanner: MalwareScanner = {
  scan: async () => 'clean',
}
