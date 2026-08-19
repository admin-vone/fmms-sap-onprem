/**
 * Posting an approved FMMS stock transaction to SAP — SERVER ONLY.
 *
 * This module exists to make one guarantee: **FMMS never loses track of whether SAP was told.**
 * SAP does not deduplicate goods movements, so a double post permanently corrupts the client's
 * stock and no later code change undoes it. Everything below is shaped by that.
 *
 * The protocol, in order (RULES §6, §8, §9):
 *   1. The Mongo approval transaction has ALREADY committed. Nothing here can roll it back.
 *   2. Write the INTENT (`pending` + the idempotency key) in its own update, before calling SAP.
 *      If the process dies at any instant after this, the row reads `pending` = "may have posted",
 *      which is exactly the reconcile trigger. There is no window where the attempt is invisible.
 *   3. Call SAP once. Never retried here, at any level.
 *   4. Record the outcome. A timeout is `unknown`, NEVER `failed` — SAP may have committed.
 *
 * An `unknown` is resolved by reading the document back by the reference we wrote into
 * `MaterialDocumentHeaderText`, never by posting again.
 */

import 'server-only'
import StockTransaction from '@/models/StockTransaction'
import SapIntegrationLogModel from '@/models/SapIntegrationLog'
import { getSapConfig, isSapEnabled } from './config'
import { ODataSapClient } from './odata-client'
import { SapError } from './errors'
import { buildGoodsIssue, buildGoodsReceipt, type SapMovementItem } from './goods-movement'
import type { SapClient, SapMaterialDocumentRef } from './types'

export type SapPostStatus = 'pending' | 'posted' | 'failed' | 'unknown' | 'skipped'

export interface SapPostOutcome {
  status: SapPostStatus
  materialDocument?: string
  materialDocumentYear?: string
  message: string
}

/** Transaction types that map to a SAP goods movement. Nothing else posts (Annexure E §12). */
const POSTABLE_TYPES: Record<string, 'issue' | 'receipt'> = {
  issue: 'issue',
  receipt: 'receipt',
}

/**
 * Anything that is not the local mock is a live SAP system, and an UNCONFIRMED movement type must
 * not reach one. Defaults to LIVE on anything unrecognised — the safe direction to be wrong in.
 */
function isLiveTarget(baseUrl: string): boolean {
  try {
    const host = new URL(baseUrl).hostname
    return host !== 'localhost' && host !== '127.0.0.1' && host !== '::1'
  } catch {
    return true
  }
}

/**
 * Which outcomes mean "SAP definitely did not post" (safe to retry) versus "we cannot know"
 * (must reconcile). Getting this wrong in the optimistic direction is what double-posts stock, so
 * anything ambiguous is deliberately classified as `unknown`.
 */
function statusForError(error: SapError): 'failed' | 'unknown' {
  switch (error.kind) {
    // Never reached SAP, or SAP rejected it outright before posting anything.
    case 'config':
    case 'unconfirmed':
    case 'circuitOpen':
    case 'rateLimited':
    case 'auth':
    case 'forbidden':
    case 'notFound':
    case 'odata':
    case 'disabled':
      return 'failed'
    // The request may have been received and committed before the connection died, or the response
    // may have been unreadable. Both mean: do not assume, read it back.
    case 'timeout':
    case 'network':
    case 'parse':
    default:
      return 'unknown'
  }
}

/**
 * What actually goes in front of an operator.
 *
 * `SapError.detail` holds SAP's OWN sentence (parsed by `extractODataError`); `message` is only our
 * generic category. Storing just the category is what left the first live rejection reading
 * "odata: SAP rejected the posting" — true, useless, and it cost a diagnosis round trip. Lead with
 * SAP's words and keep ours as the fallback.
 */
function describeError(error: SapError): string {
  return error.detail ? `${error.kind}: ${error.detail}` : `${error.kind}: ${error.message}`
}

async function writeLog(entry: {
  correlationId: string
  operation: string
  endpoint: string
  ok: boolean
  durationMs: number
  error?: SapError
  summary?: string
}): Promise<void> {
  try {
    await SapIntegrationLogModel.create({
      correlationId: entry.correlationId,
      direction: 'outbound',
      operation: entry.operation,
      endpoint: entry.endpoint,
      httpStatus: entry.error?.httpStatus ?? null,
      ok: entry.ok,
      durationMs: entry.durationMs,
      errorKind: entry.error?.kind ?? null,
      // SAP's own text, not our category — the audit log is the place you go when the UI is gone.
      errorMessage: entry.error ? describeError(entry.error) : null,
      requestSummary: entry.summary ?? null,
      responseSummary: null,
    })
  } catch {
    // The audit log must never be the reason a posting result is lost.
  }
}

/** Map FMMS items onto the SAP payload shape using the facts snapshotted when they were picked. */
function toMovementItems(tx: any): SapMovementItem[] {
  return (tx.items || []).map((item: any) => ({
    material: item.sapMaterial,
    plant: item.sapPlant,
    storageLocation: item.sapStorageLocation,
    // Order unit wins when present: a PO-referenced receipt is expressed in the PO line's unit.
    entryUnit: item.sapOrderUnit || item.sapBaseUnit,
    quantity: String(item.quantity),
    purchaseOrder: tx.purchaseOrderNumber || undefined,
    purchaseOrderItem: item.sapPurchaseOrderItem || undefined,
  }))
}

function buildClient(): { client: SapClient; live: boolean; endpoint: string } {
  const config = getSapConfig()
  return {
    client: new ODataSapClient(config),
    live: isLiveTarget(config.baseUrl),
    endpoint: `${config.services.materialDocument}/A_MaterialDocumentHeader`,
  }
}

/**
 * Post an approved SAP-sourced transaction. Safe to call for every approval: it returns without
 * touching SAP for FMMS-sourced transactions, non-postable types, or an already-posted record.
 *
 * Never throws. A posting problem is recorded on the transaction and surfaced in the response; it
 * must not turn a successful, already-committed approval into an error for the user.
 */
export async function postApprovedTransaction(transactionId: string): Promise<SapPostOutcome | null> {
  const tx = await StockTransaction.findById(transactionId)
  if (!tx || tx.partSource !== 'sap') return null

  if (!isSapEnabled()) {
    await StockTransaction.updateOne({ _id: tx._id }, { $set: { sapPostStatus: 'skipped', sapLastError: null } })
    return { status: 'skipped', message: 'SAP integration is disabled' }
  }

  const movement = POSTABLE_TYPES[tx.transactionType]
  if (!movement) {
    await StockTransaction.updateOne({ _id: tx._id }, { $set: { sapPostStatus: 'skipped' } })
    return { status: 'skipped', message: `${tx.transactionType} transactions are not posted to SAP` }
  }

  const reference: string = tx.transactionNumber
  const started = Date.now()

  // ── Step 2: the intent record, AND the idempotency check, as ONE operation. ──
  //
  // Idempotency (RULES §9). `posted`, `pending` and `unknown` all mean "SAP may already hold this
  // document", so none of them may post again — they go through reconcile instead.
  //
  // This is a conditional update rather than a read-then-write on purpose. Two callers can reach
  // this concurrently on a single instance — an approval (`status/route.ts`) and the operator
  // retry (`[id]/sap/route.ts`), which reads state independently — and if both read the status
  // before either wrote `pending`, both would post. SAP does not deduplicate goods movements, so
  // that permanently corrupts the client's stock and no later change undoes it. Making the write
  // BE the check removes the window entirely.
  //
  // `$nin` also matches a missing field, which is what a never-attempted transaction has
  // (`models/StockTransaction.ts:231` defaults it to undefined) — so a first post still claims.
  const claimed = await StockTransaction.findOneAndUpdate(
    { _id: tx._id, sapPostStatus: { $nin: ['posted', 'pending', 'unknown'] } },
    {
      $set: { sapPostStatus: 'pending', sapIdempotencyKey: reference, sapLastError: null },
      $inc: { sapPostAttempts: 1 },
    },
    { new: true },
  )

  if (!claimed) {
    // Someone else holds the claim. Report what the record says now, and post nothing.
    const current = await StockTransaction.findById(tx._id).lean() as any
    const status = (current?.sapPostStatus as SapPostStatus) || 'pending'
    return {
      status,
      materialDocument: current?.sapMaterialDocumentNumber,
      materialDocumentYear: current?.sapMaterialDocumentYear,
      message: `Already ${status} in SAP — not posting again`,
    }
  }

  let endpoint = ''
  try {
    const { client, live, endpoint: ep } = buildClient()
    endpoint = ep
    const items = toMovementItems(tx)
    // ⚠️ `reference` is the FMMS transaction number (header text, the reconcile key);
    // `tx.referenceNumber` is the VENDOR's document. Two different fields — do not swap them.
    const payload =
      movement === 'issue'
        ? buildGoodsIssue(reference, items, live)
        : buildGoodsReceipt(reference, items, live, tx.referenceNumber)

    const ref: SapMaterialDocumentRef = await client.postGoodsMovement(payload)

    await StockTransaction.updateOne(
      { _id: tx._id },
      {
        $set: {
          sapPostStatus: 'posted',
          sapMaterialDocumentNumber: ref.materialDocument,
          sapMaterialDocumentYear: ref.materialDocumentYear,
          sapLastError: null,
        },
      },
    )
    await writeLog({
      correlationId: reference,
      operation: movement === 'issue' ? 'postGoodsIssue' : 'postGoodsReceipt',
      endpoint,
      ok: true,
      durationMs: Date.now() - started,
      summary: `${items.length} item(s)`,
    })
    return {
      status: 'posted',
      materialDocument: ref.materialDocument,
      materialDocumentYear: ref.materialDocumentYear,
      message: `Posted to SAP as material document ${ref.materialDocument}/${ref.materialDocumentYear}`,
    }
  } catch (error) {
    const sapError = error instanceof SapError ? error : new SapError({ kind: 'network', message: String(error) })
    const status = statusForError(sapError)

    await StockTransaction.updateOne(
      { _id: tx._id },
      { $set: { sapPostStatus: status, sapLastError: describeError(sapError) } },
    )
    await writeLog({
      correlationId: reference,
      operation: movement === 'issue' ? 'postGoodsIssue' : 'postGoodsReceipt',
      endpoint,
      ok: false,
      durationMs: Date.now() - started,
      error: sapError,
    })
    return {
      status,
      message:
        status === 'unknown'
          ? 'SAP did not confirm the posting. It may have been recorded — reconcile before retrying.'
          : // `describeError`, NOT `sapError.message`. The message is our own CATEGORY label — for a
            // rejected posting `odata-client.ts` sets it to the literal 'SAP rejected the posting',
            // so the old template rendered "SAP rejected the posting: SAP rejected the posting" and
            // dropped SAP's actual sentence entirely. Observed live on 2 Aug: the stored
            // `sapLastError` read "Posting only possible in periods 2026/07 and 2026/06 in company
            // code SG20" while the operator's toast carried none of it. SAP's own words are in
            // `.detail`, which `describeError` prefers — the same helper the record already uses.
            describeError(sapError),
    }
  }
}

/**
 * Resolve an `unknown` or stuck `pending` by asking SAP whether our reference exists.
 * This is the ONLY route out of an ambiguous state — the alternative is posting again.
 */
export async function reconcileTransaction(transactionId: string): Promise<SapPostOutcome | null> {
  const tx = await StockTransaction.findById(transactionId)
  if (!tx || tx.partSource !== 'sap') return null
  if (!isSapEnabled()) return { status: 'skipped', message: 'SAP integration is disabled' }

  const reference: string = tx.sapIdempotencyKey || tx.transactionNumber
  const started = Date.now()
  try {
    const { client, endpoint } = buildClient()
    const found = await client.findDocumentByReference(reference)

    if (found) {
      await StockTransaction.updateOne(
        { _id: tx._id },
        {
          $set: {
            sapPostStatus: 'posted',
            sapMaterialDocumentNumber: found.materialDocument,
            sapMaterialDocumentYear: found.materialDocumentYear,
            sapLastError: null,
          },
        },
      )
      await writeLog({ correlationId: reference, operation: 'reconcile', endpoint, ok: true, durationMs: Date.now() - started, summary: 'adopted existing document' })
      return {
        status: 'posted',
        materialDocument: found.materialDocument,
        materialDocumentYear: found.materialDocumentYear,
        message: `SAP already holds this movement as ${found.materialDocument}/${found.materialDocumentYear} — adopted, not re-posted`,
      }
    }

    // Confirmed absent: now, and only now, is a retry safe.
    await StockTransaction.updateOne(
      { _id: tx._id },
      { $set: { sapPostStatus: 'failed', sapLastError: 'Reconcile confirmed SAP holds no such document' } },
    )
    await writeLog({ correlationId: reference, operation: 'reconcile', endpoint, ok: true, durationMs: Date.now() - started, summary: 'no document found' })
    return { status: 'failed', message: 'SAP holds no document for this transaction — safe to retry' }
  } catch (error) {
    const sapError = error instanceof SapError ? error : new SapError({ kind: 'network', message: String(error) })
    // A failed reconcile changes nothing: the state stays ambiguous rather than becoming a guess.
    await writeLog({ correlationId: reference, operation: 'reconcile', endpoint: '', ok: false, durationMs: Date.now() - started, error: sapError })
    return { status: (tx.sapPostStatus as SapPostStatus) || 'unknown', message: `Could not reach SAP to reconcile: ${sapError.message}` }
  }
}

/**
 * Cancel a posted document in SAP after the FMMS transaction was cancelled.
 *
 * Cancellation-first: no movement type, SAP derives the reversal (PLAN §3 decision 8). Both document
 * numbers are kept — the original is never overwritten (Annexure E IT-11).
 */
export async function cancelPostedTransaction(transactionId: string): Promise<SapPostOutcome | null> {
  const tx = await StockTransaction.findById(transactionId)
  if (!tx || tx.partSource !== 'sap') return null
  if (!isSapEnabled()) return { status: 'skipped', message: 'SAP integration is disabled' }

  // SAP is reversed because FMMS was reversed — never ahead of it. `status/route.ts` only reaches
  // here on `isReversing`, so this guard is for the operator action route, which accepts
  // `{action:'cancel'}` on any transaction: without it, cancelling the document of an APPROVED
  // transaction leaves the stock issued in FMMS and returned in SAP, with nothing recording that
  // the two now disagree.
  if (tx.status !== 'cancelled') {
    return {
      status: (tx.sapPostStatus as SapPostStatus) || 'skipped',
      message: 'Cancel the FMMS transaction first — SAP is reversed to follow it, not ahead of it',
    }
  }

  // Only a confirmed posting can be cancelled. An `unknown` must be reconciled first, or we would
  // be cancelling a document we are not sure exists.
  if (tx.sapPostStatus !== 'posted' || !tx.sapMaterialDocumentNumber) {
    return { status: (tx.sapPostStatus as SapPostStatus) || 'skipped', message: 'Nothing posted in SAP to cancel' }
  }

  const reference: string = tx.sapIdempotencyKey || tx.transactionNumber
  const started = Date.now()

  // Claim the reversal the same way the post is claimed above, and for the same reason: two
  // concurrent cancels would otherwise both read "not yet reversed" and issue two `Cancel` calls
  // against one material document. The local mock rejects the second, and real SAP very likely
  // does too — but relying on the far side to catch our own double-send is not a guard.
  const claimedReversal = await StockTransaction.findOneAndUpdate(
    { _id: tx._id, sapReversalStatus: { $nin: ['reversed', 'pending'] } },
    { $set: { sapReversalStatus: 'pending' } },
    { new: true },
  )
  if (!claimedReversal) {
    const current = await StockTransaction.findById(tx._id).lean() as any
    return { status: 'posted', message: `Cancellation already ${current?.sapReversalStatus ?? 'in progress'}` }
  }

  try {
    const { client, endpoint } = buildClient()
    const ref = await client.cancelMaterialDocument(tx.sapMaterialDocumentNumber, tx.sapMaterialDocumentYear)

    await StockTransaction.updateOne(
      { _id: tx._id },
      {
        $set: {
          sapReversalStatus: 'reversed',
          sapReversalDocumentNumber: ref.materialDocument,
          sapReversalDocumentYear: ref.materialDocumentYear,
        },
      },
    )
    await writeLog({ correlationId: reference, operation: 'cancelMaterialDocument', endpoint, ok: true, durationMs: Date.now() - started, summary: `reversal ${ref.materialDocument}` })
    return {
      status: 'posted',
      materialDocument: ref.materialDocument,
      materialDocumentYear: ref.materialDocumentYear,
      message: `Cancelled in SAP — reversal document ${ref.materialDocument}/${ref.materialDocumentYear}`,
    }
  } catch (error) {
    const sapError = error instanceof SapError ? error : new SapError({ kind: 'network', message: String(error) })
    const status = statusForError(sapError)
    await StockTransaction.updateOne(
      { _id: tx._id },
      { $set: { sapReversalStatus: status === 'unknown' ? 'unknown' : 'failed', sapLastError: describeError(sapError) } },
    )
    await writeLog({ correlationId: reference, operation: 'cancelMaterialDocument', endpoint: '', ok: false, durationMs: Date.now() - started, error: sapError })
    // FMMS is already cancelled and stays cancelled — rolling back committed Mongo is forbidden.
    // The divergence is surfaced instead of hidden.
    return { status, message: `FMMS is cancelled but SAP was not: ${sapError.message}` }
  }
}
