import { cn } from '@/lib/cn'

// Status conveyed by ICON + TEXT, never color alone (12 §2). `label` is the already-localized enum
// label (00 §7). Color is decoration on top of the text+glyph. SERVER component.
type Tone = 'success' | 'warning' | 'danger' | 'neutral'

const TONES: Record<Tone, { classes: string; glyph: string }> = {
  success: { classes: 'bg-success/10 text-success', glyph: '✓' },
  warning: { classes: 'bg-warning/10 text-warning', glyph: '⏳' },
  danger: { classes: 'bg-danger/10 text-danger', glyph: '✕' },
  neutral: { classes: 'bg-surface-muted text-muted', glyph: '•' },
}

export const StatusPill = ({ tone, label }: { tone: Tone; label: string }) => {
  const { classes, glyph } = TONES[tone]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-xs rounded-pill px-sm py-xs text-xs font-medium',
        classes,
      )}
    >
      <span aria-hidden="true">{glyph}</span>
      {label}
    </span>
  )
}
