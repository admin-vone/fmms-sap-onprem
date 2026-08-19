import { NextResponse } from 'next/server'
import mongoose from 'mongoose'
import { withAuth } from '@/lib/http/with-auth'
import { isSapEnabled } from '@/lib/sap/config'
import StockTransaction from '@/models/StockTransaction'
import {
  postApprovedTransaction,
  reconcileTransaction,
  cancelPostedTransaction,
} from '@/lib/sap/post-transaction'

/**
 * POST /api/stock-transactions/[id]/sap — operator actions on a SAP posting.
 *
 * `reconcile` — ask SAP whether the document we may have posted exists, and adopt it if so. This is
 *               the ONLY way out of an `unknown`.
 * `retry`     — post again. Deliberately refused unless the state is `failed`, because `failed` is
 *               the only state that means "SAP definitely does not hold this movement". Retrying an
 *               `unknown` is how stock gets double-posted, and SAP does not deduplicate.
 * `cancel`    — cancel the posted document in SAP after the FMMS transaction was cancelled.
 *
 * Admin-only, checked server-side. Hiding a button is not authorization.
 */
export const POST = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  const { id } = await context.params
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ success: false, message: 'Invalid transaction ID format' }, { status: 400 })
  }

  if (!isSapEnabled()) {
    return NextResponse.json(
      { success: false, message: 'SAP integration is disabled on this server' },
      { status: 503 },
    )
  }

  // Scope on accessLevel, never on role — login maps both admin levels to role 'admin'.
  const isAdmin = user.accessLevel === 'super_admin' || user.accessLevel === 'department_admin'
  if (!isAdmin) {
    return NextResponse.json(
      { success: false, message: 'Only administrators can act on a SAP posting' },
      { status: 403 },
    )
  }

  const body = await request.json().catch(() => ({}))
  const action = body?.action

  if (!['retry', 'reconcile', 'cancel'].includes(action)) {
    return NextResponse.json(
      { success: false, message: 'action must be one of: retry, reconcile, cancel' },
      { status: 400 },
    )
  }

  const transaction = await StockTransaction.findById(id).lean() as any
  if (!transaction) {
    return NextResponse.json({ success: false, message: 'Stock transaction not found' }, { status: 404 })
  }
  if (transaction.partSource !== 'sap') {
    return NextResponse.json(
      { success: false, message: 'This transaction does not use SAP parts' },
      { status: 400 },
    )
  }
  if (user.accessLevel !== 'super_admin' && user.department !== transaction.department) {
    return NextResponse.json(
      { success: false, message: 'Access denied to this transaction' },
      { status: 403 },
    )
  }

  if (action === 'retry' && transaction.sapPostStatus !== 'failed') {
    return NextResponse.json(
      {
        success: false,
        message:
          transaction.sapPostStatus === 'unknown' || transaction.sapPostStatus === 'pending'
            ? 'SAP may already hold this movement. Reconcile first — retrying now risks posting it twice.'
            : `Nothing to retry: the posting is "${transaction.sapPostStatus ?? 'not attempted'}"`,
      },
      { status: 409 },
    )
  }

  const outcome =
    action === 'reconcile'
      ? await reconcileTransaction(id)
      : action === 'cancel'
        ? await cancelPostedTransaction(id)
        : await postApprovedTransaction(id)

  /*
   * The envelope must report the OUTCOME, not merely that the handler ran.
   *
   * This was a hardcoded `success: true`, so a posting SAP had refused came back as HTTP 200 with
   * `success: true` and `lib/api.ts` — which reads the envelope, not the nested status — showed a
   * GREEN toast over a failure. Seen live on 2 Aug: SAP rejected both test postings for a closed
   * posting period and the operator was told the action had worked.
   *
   * `unknown` is deliberately NOT reported as a failure. SAP may hold the document; the only safe
   * next step is reconcile, and a red error invites the retry that double-posts (RULES §8).
   */
  const failed = outcome?.status === 'failed'
  return NextResponse.json(
    { success: !failed, data: outcome, message: outcome?.message ?? 'No action taken' },
    // 422: the request was well-formed and SAP was reached — SAP refused the content. Not a 400 on
    // our input, not a 5xx on our availability.
    { status: failed ? 422 : 200 },
  )
})
