// Pure public-access policy for the guest site (18 §security). Computed server-side from the
// wedding's status + visibility — NEVER from the URL/host. Unit-tested.
type AccessInput = { status: string; visibility: string }

export const resolvePublicAccess = ({
  status,
  visibility,
}: AccessInput): { canRender: boolean; isIndexable: boolean } => {
  const isPublished = status === 'published'
  const isPublic = visibility === 'public'
  // Draft (or archived) → not rendered publicly (404). Unlisted published → render but noindex.
  return { canRender: isPublished, isIndexable: isPublished && isPublic }
}
