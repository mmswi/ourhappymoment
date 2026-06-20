import { loadServerEnv } from '@/lib/env-core'

// Validate env first so a bad config crashes the worker immediately (not mid-job).
// Imports env-core (NOT the 'server-only' env.ts), which resolves to a throw-stub here.
const env = loadServerEnv()

// Queue consumption arrives in 05-queue-and-worker. For now the worker proves it boots,
// validates env, logs ready, and stays alive.
const main = async () => {
  // eslint-disable-next-line no-console
  console.log(`worker ready (env=${env.NODE_ENV})`)

  // Keep the process alive until queues are wired in 05.
  const keepAlive = setInterval(() => {}, 1 << 30)

  const shutdown = (signal: string) => {
    console.log(`worker shutting down (${signal})`)
    clearInterval(keepAlive)
    process.exit(0)
  }

  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

await main()
