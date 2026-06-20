import { describe, expect, it } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// "No magic numbers" guard (12 DoD): component files must not inline raw hex colors or bare px.
// Values come from semantic tokens / the spacing+radius+shadow ladders.
const COMPONENTS_DIR = join(import.meta.dir)

const componentFiles = readdirSync(COMPONENTS_DIR).filter(
  (f) => (f.endsWith('.tsx') || f.endsWith('.ts')) && !f.includes('.test.'),
)

describe('design-token discipline in src/components', () => {
  it('no raw hex colors', () => {
    for (const file of componentFiles) {
      const content = readFileSync(join(COMPONENTS_DIR, file), 'utf8')
      const hexMatches = content.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []
      expect({ file, hexMatches }).toEqual({ file, hexMatches: [] })
    }
  })

  it('no bare px values in class strings', () => {
    for (const file of componentFiles) {
      const content = readFileSync(join(COMPONENTS_DIR, file), 'utf8')
      const pxMatches = content.match(/\b\d+px\b/g) ?? []
      expect({ file, pxMatches }).toEqual({ file, pxMatches: [] })
    }
  })
})
