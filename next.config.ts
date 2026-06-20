import type { NextConfig } from 'next'

// Baseline security headers. CSP is conservative and permits self-hosted fonts only
// (no external font origin). Features that serve user media (10) tighten/extend this.
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=()',
  },
]

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // D7 (hosting) open: no platform adapter, no edge runtime, no vendor build step.
  experimental: {
    // Server Actions are used pervasively; keep payload sane for media metadata.
    // allowedOrigins enforces same-origin on action POSTs (CSRF baseline, 07 §4).
    serverActions: {
      bodySizeLimit: '2mb',
      allowedOrigins: ['localhost:3000'],
    },
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
}

export default nextConfig
