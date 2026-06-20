// Trivial pure helper used by the tooling smoke test to prove the @/ path alias resolves
// from test files. Safe to delete once real lib modules exist to import in tests.
export const sum = (a: number, b: number): number => a + b
