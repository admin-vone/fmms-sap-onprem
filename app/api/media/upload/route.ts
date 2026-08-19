import { NextRequest, NextResponse } from 'next/server'
import { withAuth } from '@/lib/http/with-auth'
import { authHeader } from '@/lib/http/bearer'
import { SERVER_BASE_URL } from '@/lib/http/server-url'

/**
 * Media upload/delete, proxied to Express.
 *
 * WHY THIS ROUTE EXISTS. `lib/cloudinary-config.ts` posts to
 * `${NEXT_PUBLIC_SERVER_URL}/api/media/upload`, and that variable is baked **empty** so the request
 * is same-origin. Same-origin only reaches Express when **nginx** is in front to route `/api/media`.
 * Measured 2 Aug 2026:
 *
 *     http://localhost      (nginx) POST /api/media/upload -> 401   reaches Express
 *     http://localhost:3000 (Next)  POST /api/media/upload -> 404   no route
 *
 * **TYJ's server has no nginx and serves on :3000** (`HANDOFF` §3), so every image and video upload
 * would 404 there — the exact failure `TYJ_RELEASE_RUNBOOK` Issue 7 cost days over, and the one
 * `HANDOFF` §3 warns about by name. Display was never broken: `next.config.mjs:30` already rewrites
 * `/media/:path*` to the backend, which is why viewing works on both origins.
 *
 * Same shape as `app/api/settings/trial/route.ts`, added for the same reason.
 */

/**
 * The body is STREAMED rather than re-encoded.
 *
 * `await request.formData()` would work but buffers the whole file in the Next process before
 * forwarding it — on a 10 MB video (multer's cap, `server/src/routes/media.ts:31`) that is 10 MB of
 * heap per concurrent upload. Passing `request.body` through with the original `content-type`
 * preserves the multipart boundary exactly, so multer parses it unchanged.
 */
export const POST = withAuth(async ({ request }) => {
  const contentType = request.headers.get('content-type')
  if (!contentType?.includes('multipart/form-data')) {
    return NextResponse.json(
      { success: false, message: 'Expected multipart/form-data' },
      { status: 400 },
    )
  }

  const response = await fetch(`${SERVER_BASE_URL}/api/media/upload`, {
    method: 'POST',
    headers: { 'content-type': contentType, ...authHeader(request) },
    body: request.body,
    // Required by undici to send a streaming request body; without it the fetch throws.
    duplex: 'half',
  } as RequestInit & { duplex: 'half' })

  const data = await response.json().catch(() => ({
    success: false,
    message: 'Upload failed and the server did not explain why',
  }))
  return NextResponse.json(data, { status: response.status })
}, { connect: false })

/** `{ path: "/media/folder/file.jpg" }` — Express owns the traversal and format checks. */
export const DELETE = withAuth(async ({ request }) => {
  const body = await request.text()

  const response = await fetch(`${SERVER_BASE_URL}/api/media/upload`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', ...authHeader(request) },
    body,
  })

  const data = await response.json().catch(() => ({ success: false, message: 'Delete failed' }))
  return NextResponse.json(data, { status: response.status })
}, { connect: false })
