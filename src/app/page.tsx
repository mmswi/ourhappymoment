// Minimal Server Component landing page proving the app renders. No 'use client'.
// Next requires a default export for page.tsx (the single sanctioned exception).
const HomePage = () => {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">ourhappymoment</h1>
      <p className="text-balance text-gray-600">
        The wedding operating system. Walking skeleton is alive.
      </p>
    </main>
  )
}

export default HomePage
