import type { Metadata } from 'next'
import { LiveRegionProvider } from '@/components/live-region'
import './globals.css'

export const metadata: Metadata = {
  title: 'ourhappymoment',
  description: 'Planifică-ți nunta de la cap la coadă.',
}

// Font wiring: --font-sans is consumed by tailwind.config.ts. The concrete self-hosted
// typeface (via next/font/local) is a 12-design-system decision; until then the Tailwind
// fontFamily falls back to system-ui. This keeps the build offline-friendly (no font CDN).
// TODO(review): wire next/font/local with the chosen typeface in 12-design-system-and-a11y.

// Next requires a default export for layout.tsx (the single sanctioned exception).
const RootLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <html lang="ro">
      <body className="font-body antialiased">
        <LiveRegionProvider>{children}</LiveRegionProvider>
      </body>
    </html>
  )
}

export default RootLayout
