import { z } from 'zod'

// --- normalization helpers (pure, unit-tested) ---
export const normalizeEmail = (email: string): string => email.trim().toLowerCase()
export const normalizeName = (name: string): string => name.trim().replace(/\s+/g, ' ')

// E.164 with Romanian default (+40). Best-effort; the form validates shape, import is lenient.
export const normalizePhone = (phone: string): string => {
  const cleaned = phone.replace(/[^\d+]/g, '')
  if (cleaned.startsWith('+')) return cleaned
  if (cleaned.startsWith('0')) return `+40${cleaned.slice(1)}`
  if (cleaned.startsWith('40')) return `+${cleaned}`
  return cleaned ? `+40${cleaned}` : ''
}

// --- schemas (form boundaries) ---
export const guestGroupSchema = z.object({
  weddingId: z.uuid(),
  label: z.string().min(1).max(120),
  primaryContactName: z.string().max(120).optional(),
  primaryContactPhone: z.string().max(40).optional(),
  primaryContactEmail: z.string().max(160).optional(),
  invitedHeadcount: z.coerce.number().int().positive().optional(),
  notes: z.string().max(1000).optional(),
})
export type GuestGroupInput = z.infer<typeof guestGroupSchema>

export const guestSchema = z.object({
  weddingId: z.uuid(),
  guestGroupId: z.uuid(),
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  phone: z.string().max(40).optional(),
  email: z.string().max(160).optional(),
  ageBand: z.enum(['adult', 'child']).default('adult'),
  isPrimaryContact: z.boolean().default(false),
  dietary: z.string().max(280).optional(),
  notes: z.string().max(1000).optional(),
})
export type GuestInput = z.infer<typeof guestSchema>

export const updateGuestSchema = guestSchema
  .omit({ weddingId: true, guestGroupId: true })
  .extend({ guestId: z.uuid() })
export type UpdateGuestInput = z.infer<typeof updateGuestSchema>

// --- import row parsing (pure, lenient, collects errors) ---
export type ParsedImportRow = {
  groupLabel: string
  firstName: string
  lastName: string
  phone?: string
  email?: string
  ageBand: 'adult' | 'child'
}

export type ImportRowResult = { ok: true; row: ParsedImportRow } | { ok: false; errors: string[] }

const str = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

export const parseImportRow = (raw: Record<string, unknown>): ImportRowResult => {
  const errors: string[] = []
  const firstName = normalizeName(str(raw.firstName ?? raw.first_name ?? raw.prenume))
  const lastName = normalizeName(str(raw.lastName ?? raw.last_name ?? raw.nume))
  const groupLabel = normalizeName(str(raw.group ?? raw.family ?? raw.familie)) || lastName
  if (!firstName) errors.push('errors.guests.import.missingFirstName')
  if (!lastName) errors.push('errors.guests.import.missingLastName')

  const rawEmail = str(raw.email)
  const email = rawEmail ? normalizeEmail(rawEmail) : undefined
  const rawPhone = str(raw.phone ?? raw.telefon)
  const phone = rawPhone ? normalizePhone(rawPhone) : undefined
  const ageRaw = str(raw.ageBand ?? raw.age ?? raw.varsta).toLowerCase()
  const ageBand: 'adult' | 'child' = ageRaw === 'child' || ageRaw === 'copil' ? 'child' : 'adult'

  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, row: { groupLabel, firstName, lastName, phone, email, ageBand } }
}

// Dedupe parsed rows within a wedding by phone-or-email (pure, unit-tested).
export const dedupeImportRows = (rows: ParsedImportRow[]): ParsedImportRow[] => {
  const seen = new Set<string>()
  const result: ParsedImportRow[] = []
  for (const row of rows) {
    const key = row.email ?? row.phone ?? `${row.firstName}|${row.lastName}|${row.groupLabel}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push(row)
  }
  return result
}
