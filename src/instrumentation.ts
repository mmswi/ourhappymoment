import { loadServerEnv } from '@/lib/env-core'

// Next calls register() once at server boot. Forcing the env parse here makes a bad
// env crash the web process immediately, not on the first request.
export const register = () => {
  loadServerEnv()
}
