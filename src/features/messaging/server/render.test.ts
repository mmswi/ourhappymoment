import { describe, expect, it } from 'bun:test'
import { renderTemplate } from '@/features/messaging/server/render'

describe('renderTemplate', () => {
  it('interpolates placeholders including the magic link', () => {
    const rendered = renderTemplate({
      subject: 'Invitație de la {{coupleNames}}',
      body: 'Salut {{firstName}}! Confirmă aici: {{magicLink}}',
      variables: {
        coupleNames: 'Mihai & Andreea',
        firstName: 'Ana',
        magicLink: 'https://app/i/ABC123',
      },
    })
    expect(rendered.subject).toBe('Invitație de la Mihai & Andreea')
    expect(rendered.body).toBe('Salut Ana! Confirmă aici: https://app/i/ABC123')
  })

  it('replaces unknown placeholders with empty string and tolerates whitespace', () => {
    const rendered = renderTemplate({
      body: 'Hi {{ name }}, {{missing}}done',
      variables: { name: 'Bob' },
    })
    expect(rendered.body).toBe('Hi Bob, done')
    expect(rendered.subject).toBeUndefined()
  })
})
