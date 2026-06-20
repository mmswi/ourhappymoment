import { mock } from 'bun:test'

// `server-only` resolves to a throw-stub outside Next's bundler (no react-server condition).
// Mock it to a no-op so integration tests can import server/ modules + the db client.
mock.module('server-only', () => ({}))
