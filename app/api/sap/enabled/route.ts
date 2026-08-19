import { NextResponse } from 'next/server'
import { withAuth } from '@/lib/http/with-auth'
import { isSapEnabled } from '@/lib/sap/config'

/**
 * GET /api/sap/enabled — is the SAP module switched on for this deployment?
 *
 * Exists because the flag is read at RUNTIME (so it can be flipped on TYJ's server with an env edit
 * and a restart) and therefore cannot be a baked `NEXT_PUBLIC_*` value the sidebar could read
 * directly. Deliberately trivial: no DB access, no SAP call, no configuration detail leaked — just
 * a boolean, so it is cheap enough for the sidebar to ask on every session.
 */
export const GET = withAuth(
  async () =>
    NextResponse.json(
      { success: true, data: { enabled: isSapEnabled() }, message: 'OK' },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } },
    ),
  // No Mongo connection needed for a flag read.
  { connect: false },
)
