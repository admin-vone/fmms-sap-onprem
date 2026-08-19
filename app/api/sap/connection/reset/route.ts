import { NextResponse } from 'next/server'
import { withAuth } from '@/lib/http/with-auth'
import { isSapEnabled } from '@/lib/sap/config'
import { getGuardSnapshot, resetGuard } from '@/lib/sap/outbound-guard'

/**
 * POST /api/sap/connection/reset — clear the SAP circuit breaker and the credential latch.
 *
 * Exists because the latch had no exit. A single 401 from SAP — an expired service-user password,
 * a momentary gateway refusal — permanently disabled the integration, and the only documented
 * recovery was restarting the container. That is not a thing to discover during a client demo.
 *
 * super_admin ONLY, and deliberately narrower than the refresh endpoint: clearing the latch
 * re-enables outbound calls with credentials SAP has already rejected once, and repeated failed
 * logons lock the SAP service user for everybody including TYJ's own staff. The operator is
 * asserting they have checked the credential.
 *
 * This resets in-process state only. It writes nothing, and it does not call SAP.
 */
export const POST = withAuth(
  async ({ user }) => {
    if (!isSapEnabled()) {
      return NextResponse.json(
        { success: false, message: 'SAP integration is disabled on this server' },
        { status: 503 },
      )
    }

    if (user.accessLevel !== 'super_admin') {
      return NextResponse.json(
        { success: false, message: 'Only a super administrator can reset the SAP connection' },
        { status: 403 },
      )
    }

    const before = getGuardSnapshot()
    resetGuard()

    // Server-side only: which credential failed is an operational detail, not something to echo.
    console.warn(
      `[sap] connection guard reset by ${user.id} (was circuit=${before.circuit}, credentialsSuspect=${before.credentialsSuspect})`,
    )

    return NextResponse.json(
      {
        success: true,
        data: { previous: { circuit: before.circuit, credentialsSuspect: before.credentialsSuspect } },
        message: 'SAP connection reset. The next refresh will retry.',
      },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } },
    )
  },
  // No database work — this is in-process state.
  { connect: false },
)
