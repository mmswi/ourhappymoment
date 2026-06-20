import { z } from 'zod'
import { activeLocaleSchema } from '@/i18n/config'

// Password strength: ≥10 chars with at least one letter and one digit (kept simple + testable).
export const passwordSchema = z
  .string()
  .min(10, 'too_small')
  .refine((value) => /[a-zA-Z]/.test(value) && /\d/.test(value), 'weak')

export const registerSchema = z.object({
  name: z.string().min(1).max(120),
  email: z.email(),
  password: passwordSchema,
  locale: activeLocaleSchema.default('ro'),
})
export type RegisterInput = z.infer<typeof registerSchema>

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
})
export type LoginInput = z.infer<typeof loginSchema>

export const updateProfileSchema = z.object({
  name: z.string().min(1).max(120),
  locale: activeLocaleSchema,
})
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: passwordSchema,
})
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>
