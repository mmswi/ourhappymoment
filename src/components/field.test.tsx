import { describe, expect, it } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { Field } from '@/components/field'
import { Input } from '@/components/input'

// a11y contract test via static render — no jsdom/RTL needed for these wiring assertions.
describe('Field a11y wiring', () => {
  it('links label to control and omits aria-invalid when there is no error', () => {
    const html = renderToStaticMarkup(
      <Field id="fullName" label="Full name">
        {(aria) => <Input name="fullName" {...aria} />}
      </Field>,
    )
    expect(html).toContain('for="fullName"')
    expect(html).toContain('id="fullName"')
    expect(html).not.toContain('aria-invalid')
  })

  it('wires aria-invalid + aria-describedby to the error, announced via role=alert', () => {
    const html = renderToStaticMarkup(
      <Field id="email" label="Email" hint="We never share it" error="Invalid email">
        {(aria) => <Input name="email" {...aria} />}
      </Field>,
    )
    expect(html).toContain('aria-invalid="true"')
    expect(html).toContain('aria-describedby="email-hint email-error"')
    expect(html).toContain('role="alert"')
    expect(html).toContain('Invalid email')
  })
})
