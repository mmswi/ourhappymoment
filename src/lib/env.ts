// server-only convenience for Server Components / actions.
import 'server-only'
import { loadServerEnv } from '@/lib/env-core'

export const serverEnv = loadServerEnv() // parsed once, on import (in the Next graph only)
