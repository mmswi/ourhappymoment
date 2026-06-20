import { getWeddingSlugById } from '@/features/weddings/server/queries'
import { verifyMagicLink } from '@/lib/auth/magic-link'
import { serverEnv } from '@/lib/env'

// Magic-link entry: verify the token → establish a guest session (cookie) → redirect to the
// household's RSVP page. A route handler so cookies are writable (verifyMagicLink sets the session).
export const GET = async (
  request: Request,
  { params }: { params: Promise<{ token: string }> },
): Promise<Response> => {
  const { token } = await params
  const forwardedFor = request.headers.get('x-forwarded-for') ?? 'unknown'
  const ip = forwardedFor.split(',')[0]?.trim() ?? 'unknown'

  const result = await verifyMagicLink(token, ip)
  const base = serverEnv.NEXT_PUBLIC_APP_URL

  if (!result.ok) {
    return Response.redirect(`${base}/?link=${result.error}`, 303)
  }

  const slug = await getWeddingSlugById(result.weddingId)
  const target = slug ? `${base}/${slug}/rsvp` : `${base}/`
  return Response.redirect(target, 303)
}
