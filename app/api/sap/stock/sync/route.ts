import { NextResponse } from 'next/server'
import { withAuth } from '@/lib/http/with-auth'
import { getSapConfig, isSapEnabled } from '@/lib/sap/config'
import { buildScopeKey, isSyncInFlight, syncStock } from '@/lib/sap/stock-sync'
import { consumeSyncToken } from '@/lib/sap/rate-limit'
import { SapError, toSapError } from '@/lib/sap/errors'

/**
 * POST /api/sap/stock/sync — force a refresh from SAP.
 *
 * Admin-only ON PURPOSE, even though VIEWING the module is open to every authenticated user
 * (owner decision, 25 Jul). Pressing this button sends outbound load to TYJ's SAP sandbox, so it is
 * not a read: it is an action against the client's system, and it is rate limited per user on top.
 *
 * Authorization is checked HERE, server-side. Hiding the button in the UI is cosmetic — the
 * privilege-escalation class of bug in this codebase came from exactly that assumption.
 */
export const POST = withAuth(async ({ request, user }) => {
  if (!isSapEnabled()) {
    return NextResponse.json(
      { success: false, message: 'SAP integration is disabled on this server' },
      { status: 503 },
    )
  }

  // Layer 1: coarse access gate. Scope on accessLevel, NEVER on role — login maps both super_admin
  // and department_admin to role 'admin', so a role check would let any dept admin through.
  const isAdmin = user.accessLevel === 'super_admin' || user.accessLevel === 'department_admin'
  if (!isAdmin) {
    return NextResponse.json(
      { success: false, message: 'Only administrators can refresh SAP data' },
      { status: 403 },
    )
  }

  // A refresh already running? JOIN it rather than rejecting.
  //
  // syncStock's in-flight dedupe already collapses concurrent refreshes into one SAP call, so a
  // second click costs TYJ nothing — yet it used to hit the rate limiter first and return 429,
  // which reads as a fault to anyone watching. Awaiting the existing run gives the second clicker
  // the same real result, and consumes no budget.
  let config: ReturnType<typeof getSapConfig>
  try {
    config = getSapConfig()
  } catch (error) {
    const sapError = error instanceof SapError ? error : toSapError(error)
    return NextResponse.json(
      { success: false, message: sapError.toUserMessage(), error: sapError.kind },
      { status: 503 },
    )
  }

  const scopeKey = buildScopeKey(config.scope.plant, config.scope.storageLocations)
  if (isSyncInFlight(scopeKey)) {
    const joined = await syncStock(config)
    return NextResponse.json(
      {
        success: true,
        data: { status: joined.status, runId: joined.runId, rowsFetched: joined.rowsFetched, rowsUpserted: joined.rowsUpserted, rowsSwept: joined.rowsSwept, descriptionsResolved: joined.descriptionsResolved, durationMs: joined.durationMs, finishedAt: joined.finishedAt },
        message: 'A refresh was already running; showing its result.',
      },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } },
    )
  }

  // Rate limit AFTER authorization, so an unauthorized caller cannot burn a real user's budget.
  const limit = consumeSyncToken(user.id)
  if (!limit.allowed) {
    return NextResponse.json(
      {
        success: false,
        message:
          limit.reason === 'global'
            ? 'The SAP refresh limit for this server has been reached. Please try again later.'
            : 'Please wait before refreshing SAP data again.',
      },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    )
  }

  try {
    // ?force=true lets an admin clear a scope whose drop they have confirmed is real. Without it
    // the sweep guard is a one-way door: a legitimately-emptied scope keeps serving stale rows
    // with no supported way to clear them.
    const force = request.nextUrl.searchParams.get('force') === 'true'
    const result = await syncStock(config, force)

    if (result.status === 'failed') {
      return NextResponse.json(
        {
          success: false,
          message: result.error ?? 'The SAP refresh failed',
          data: { status: result.status, runId: result.runId },
        },
        { status: 502 },
      )
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          status: result.status,
          runId: result.runId,
          rowsFetched: result.rowsFetched,
          rowsUpserted: result.rowsUpserted,
          rowsSwept: result.rowsSwept,
          descriptionsResolved: result.descriptionsResolved,
          durationMs: result.durationMs,
          finishedAt: result.finishedAt,
        },
        message:
          result.status === 'partial'
            // Report the ACTUAL reason — "no rows" was wrong when a truncated read returned some.
            ? result.sweepSkippedReason ?? `SAP returned ${result.rowsFetched} rows — existing data was kept`
            : `Updated ${result.rowsUpserted} rows from SAP${result.rowsSwept > 0 ? `, removed ${result.rowsSwept}` : ''}`,
      },
      { status: 200, headers: { 'Cache-Control': 'private, no-store' } },
    )
  } catch (error) {
    const sapError = error instanceof SapError ? error : toSapError(error)
    // The user-safe message never leaks a host, a credential, or a raw payload.
    return NextResponse.json(
      { success: false, message: sapError.toUserMessage(), error: sapError.kind },
      { status: sapError.kind === 'config' || sapError.kind === 'disabled' ? 503 : 502 },
    )
  }
})
