import 'server-only'
import { hash, verify } from '@node-rs/argon2'
import { serverEnv } from '@/lib/env'

// Argon2id password hashing. @node-rs/argon2 defaults to Argon2id (the const-enum `Algorithm`
// can't be imported under verbatimModuleSyntax, and the default is exactly what we want).
// Params from env (memory/time/parallelism). NEVER log or return password material.
const options = {
  memoryCost: serverEnv.ARGON2_MEMORY_KIB,
  timeCost: serverEnv.ARGON2_TIME_COST,
  parallelism: serverEnv.ARGON2_PARALLELISM,
}

export const hashPassword = async (plaintext: string): Promise<string> => hash(plaintext, options)

export const verifyPassword = async (digest: string, plaintext: string): Promise<boolean> => {
  try {
    return await verify(digest, plaintext)
  } catch {
    // A malformed digest must read as "wrong password", never throw internals to the caller.
    return false
  }
}
