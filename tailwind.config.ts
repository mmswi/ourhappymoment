import type { Config } from 'tailwindcss'

// Wiring only — design tokens (color/spacing/type scales) are filled by
// 12-design-system-and-a11y.md. No magic numbers; tokens map to the design system.
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}

export default config
