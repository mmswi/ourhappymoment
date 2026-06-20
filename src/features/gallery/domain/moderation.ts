// Pure post-processing status rule (25). After 10's media pipeline finishes, auto-mode publishes
// immediately; manual-mode holds for a moderator.
export type ModerationMode = 'auto' | 'manual'
export type ModerationStatus = 'pending' | 'approved' | 'rejected'

export const statusAfterProcessing = (mode: ModerationMode): 'approved' | 'pending' =>
  mode === 'auto' ? 'approved' : 'pending'
