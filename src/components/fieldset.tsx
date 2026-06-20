import type { ReactNode } from 'react'

// <fieldset> + <legend> for grouped controls (per-person RSVP, menu choice). SERVER component.
export const Fieldset = ({ legend, children }: { legend: string; children: ReactNode }) => (
  <fieldset className="flex flex-col gap-sm rounded-md border border-border p-md">
    <legend className="px-xs text-sm font-medium text-foreground">{legend}</legend>
    {children}
  </fieldset>
)
