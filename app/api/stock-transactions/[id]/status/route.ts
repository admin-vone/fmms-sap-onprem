import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import connectDB from '@/lib/mongodb';
import mongoose from 'mongoose';
import StockTransaction from '@/models/StockTransaction';
import { applyInventoryForTransaction, reverseInventoryForTransaction, type AppliedInventoryChange } from '@/lib/inventory-db';
import { createLogEntryServer } from '@/lib/log-tracking';
import { postApprovedTransaction, cancelPostedTransaction } from '@/lib/sap/post-transaction';
import { APPLIED_STATUSES, isAppliedStatus } from '@/lib/constants/stock';



/**
 * Whether `user` may move `transaction` to `newStatus`.
 * Non-transfer transactions: super admin, or a department admin of the transaction's
 * department. Transfers (two-party): approving requires a destination-department admin;
 * other changes (e.g. cancelling a pending transfer) are allowed for a source OR
 * destination admin. Super admins may do anything.
 */
function canManageTransaction(user: any, transaction: any, newStatus: string): boolean {
  if (user.accessLevel === 'super_admin') return true;
  if (user.accessLevel !== 'department_admin') return false;

  if (transaction.transactionType === 'transfer') {
    const isApprovalTransition = isAppliedStatus(newStatus);
    if (isApprovalTransition) {
      return user.department === transaction.destinationDepartment;
    }
    return (
      user.department === transaction.sourceDepartment ||
      user.department === transaction.destinationDepartment
    );
  }

  return user.department === transaction.department;
}

function appendInternalNote(existing: string | undefined, status: string, userName: string, notes: string): string {
  const line = `[${new Date().toISOString()}] Status changed to ${status} by ${userName}: ${notes}`;
  return existing ? `${existing}\n\n${line}` : line;
}

/**
 * Raised when the status claim below finds the transition already made by a concurrent request.
 * It must be distinguishable from a genuine inventory failure: one is a harmless double-click,
 * the other left the transaction untouched on purpose and has to surface as an error.
 */
class AlreadyTransitioned extends Error {
  constructor() {
    super('Transaction was already moved to this state by another request');
  }
}

/**
 * The wire shape of a transaction. Extracted verbatim from the response literal below so the
 * already-transitioned path can return the SAME shape — the browser parses these keys by name,
 * so a second, slightly different shape would be a behaviour change, not a refactor.
 */
function serializeTransaction(t: any) {
  return {
    id: t._id.toString(),
    transactionNumber: t.transactionNumber,
    transactionType: t.transactionType,
    transactionDate: t.transactionDate,
    referenceNumber: t.referenceNumber,
    description: t.description,
    sourceLocation: t.sourceLocation,
    destinationLocation: t.destinationLocation,
    sourceDepartment: t.sourceDepartment,
    destinationDepartment: t.destinationDepartment,
    supplier: t.supplier,
    recipient: t.recipient,
    recipientType: t.recipientType,
    assetId: t.assetId,
    assetName: t.assetName,
    workOrderId: t.workOrderId,
    workOrderNumber: t.workOrderNumber,
    items: t.items,
    totalAmount: t.totalAmount,
    currency: t.currency,
    createdBy: t.createdBy,
    createdByName: t.createdByName,
    department: t.department,
    approvedBy: t.approvedBy,
    approvedByName: t.approvedByName,
    approvedAt: t.approvedAt,
    status: t.status,
    priority: t.priority,
    attachments: t.attachments,
    notes: t.notes,
    internalNotes: t.internalNotes,
    totalItems: t.totalItems,
    totalQuantity: t.totalQuantity,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
    partSource: t.partSource,
    sapPostStatus: t.sapPostStatus,
    sapMaterialDocumentNumber: t.sapMaterialDocumentNumber,
    sapMaterialDocumentYear: t.sapMaterialDocumentYear,
    sapReversalStatus: t.sapReversalStatus,
    sapReversalDocumentNumber: t.sapReversalDocumentNumber,
    sapReversalDocumentYear: t.sapReversalDocumentYear,
    sapLastError: t.sapLastError,
  };
}

/**
 * A concurrent request already made this transition — almost always the same person clicking
 * Approve twice on a slow page.
 *
 * This is deliberately a 200, not a 409 (owner ruling, 30 Jul 2026). The transaction really is in
 * the state the caller asked for and the stock moved exactly once, so reporting failure would show
 * a red error immediately after an action that in fact succeeded. The message names who completed
 * it, so a genuine two-admin race is still legible.
 */
async function alreadyDoneResponse(id: string, status: string) {
  const current = await StockTransaction.findById(id).lean() as any;
  if (!current) {
    return NextResponse.json({ success: false, message: 'Stock transaction not found' }, { status: 404 });
  }
  const by = current.approvedByName;
  const at = current.approvedAt ? new Date(current.approvedAt).toISOString() : null;
  return NextResponse.json({
    success: true,
    data: { ...serializeTransaction(current), inventoryUpdate: null, sapPost: null },
    message:
      status === 'cancelled'
        ? 'Transaction was already cancelled by another request — nothing was reversed twice'
        : by
          ? `Already approved by ${by}${at ? ` at ${at}` : ''} — stock moved once`
          : `Transaction is already ${current.status}`,
  }, { status: 200 });
}

export const PUT = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  {

    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: 'Invalid transaction ID format' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const { status, notes } = body;

    if (!status) {
      return NextResponse.json(
        { success: false, message: 'Status is required' },
        { status: 400 }
      );
    }

    const validStatuses = ['draft', 'pending', 'approved', 'completed', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return NextResponse.json(
        { success: false, message: 'Invalid status value' },
        { status: 400 }
      );
    }


    const transaction = await StockTransaction.findById(id);
    if (!transaction) {
      return NextResponse.json(
        { success: false, message: 'Stock transaction not found' },
        { status: 404 }
      );
    }

    const oldStatus = transaction.status;

    // Authorization (includes the two-party transfer rule)
    if (!canManageTransaction(user, transaction, status)) {
      const msg = transaction.transactionType === 'transfer'
        ? 'Unauthorized - Transfers are approved by a destination-department administrator (or a super administrator)'
        : 'Unauthorized - Only super administrators and department administrators can update transaction status';
      return NextResponse.json({ success: false, message: msg }, { status: 403 });
    }

    // Classify the transition. Inventory is applied ONCE, on the first move into an
    // applied status, and reversed once, on cancellation of an applied transaction.
    const wasApplied = APPLIED_STATUSES.includes(oldStatus);
    const nowApplied = APPLIED_STATUSES.includes(status);
    const isApplying = nowApplied && !wasApplied && oldStatus !== status;
    const isReversing = status === 'cancelled' && wasApplied;

    const actingUser = { id: user.id, name: user.name };
    // Use the helper's own return type — the hand-written shape here omitted `partName`, which the
    // runtime object has always carried and the audit log now needs.
    let applied: AppliedInventoryChange[] | null = null;

    // The document the transition actually produced. Every branch below assigns it, and the
    // response is built from it rather than from the pre-read `transaction`.
    let claimed: any = null;

    if (isApplying) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          // ── THE CLAIM ────────────────────────────────────────────────────────────────────
          // The status flip is the FIRST write, and it is conditional on the transaction not
          // already being in an applied state — so the check and the write are one operation and
          // two concurrent approvals cannot both pass it.
          //
          // This also closes a second, subtler hole: `withTransaction` RE-RUNS this callback on a
          // write conflict. Previously the decision to apply inventory was made from `oldStatus`,
          // read outside the session, so a retried callback re-applied the same delta to the
          // quantity the winner had just committed. Now a retry re-evaluates the claim and loses.
          const doc = await StockTransaction.findOneAndUpdate(
            { _id: id, status: { $nin: APPLIED_STATUSES } },
            {
              $set: {
                status,
                updatedAt: new Date(),
                ...(status === 'approved'
                  ? { approvedBy: user.id?.toString(), approvedByName: user.name, approvedAt: new Date() }
                  : {}),
              },
            },
            { session, new: true },
          );
          if (!doc) throw new AlreadyTransitioned();

          // SAP-sourced transactions move stock in SAP, not in FMMS: there is no local Part to
          // decrement, so the inventory step is skipped entirely rather than made conditional
          // deeper down. FMMS-sourced transactions are untouched by this.
          if (doc.partSource !== 'sap') {
            // Apply every item's inventory change; throws (and rolls back) on any failure.
            applied = await applyInventoryForTransaction(doc as any, actingUser, session);
          }

          if (notes) {
            doc.internalNotes = appendInternalNote(doc.internalNotes, status, user.name, notes);
            await doc.save({ session });
          }
          claimed = doc;
        });
      } catch (invError) {
        await session.endSession();
        // A concurrent request got there first. Nothing was applied twice, and the transaction is
        // in the state the caller asked for — so this is success, not an error (see the message).
        if (invError instanceof AlreadyTransitioned) {
          return alreadyDoneResponse(id, status);
        }
        const detail = invError instanceof Error ? invError.message : 'Inventory update failed';
        // Atomic failure: nothing committed, status unchanged.
        return NextResponse.json(
          {
            success: false,
            message: 'Approval failed — inventory could not be updated, so the transaction was left unchanged',
            details: [detail],
          },
          { status: 400 }
        );
      }
      await session.endSession();
    } else if (isReversing) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          // Same claim, mirrored: only a transaction that is STILL in an applied state may be
          // reversed, so two concurrent cancellations cannot both return the stock.
          const doc = await StockTransaction.findOneAndUpdate(
            { _id: id, status: { $in: APPLIED_STATUSES } },
            { $set: { status, updatedAt: new Date() } },
            { session, new: true },
          );
          if (!doc) throw new AlreadyTransitioned();

          if (doc.partSource !== 'sap') {
            await reverseInventoryForTransaction(doc as any, actingUser, session);
          }
          if (notes) {
            doc.internalNotes = appendInternalNote(doc.internalNotes, status, user.name, notes);
            await doc.save({ session });
          }
          claimed = doc;
        });
      } catch (revError) {
        await session.endSession();
        if (revError instanceof AlreadyTransitioned) {
          return alreadyDoneResponse(id, status);
        }
        const detail = revError instanceof Error ? revError.message : 'Inventory reversal failed';
        return NextResponse.json(
          {
            success: false,
            message: 'Cancellation failed — inventory could not be reversed, so the transaction was left unchanged',
            details: [detail],
          },
          { status: 400 }
        );
      }
      await session.endSession();
    } else {
      // Status change with no inventory effect (draft/pending moves, cancelling a
      // not-yet-approved transaction, etc.).
      transaction.status = status;
      if (status === 'approved' && oldStatus !== 'approved') {
        transaction.approvedBy = user.id?.toString();
        transaction.approvedByName = user.name;
        transaction.approvedAt = new Date();
      }
      if (notes) {
        transaction.internalNotes = appendInternalNote(transaction.internalNotes, status, user.name, notes);
      }
      transaction.updatedAt = new Date();
      await transaction.save();
      claimed = transaction;
    }

    const updatedTransaction = claimed ?? transaction;

    // ── SAP posting ────────────────────────────────────────────────────────────────────────
    // Runs AFTER the Mongo transaction above has committed, never inside it: a SAP failure must
    // never roll back a goods movement FMMS has already recorded (RULES §6, PLAN §3 decision 5).
    //
    // These helpers never throw and never post twice. They are a no-op for FMMS-sourced
    // transactions, so the existing flow reaches SAP not at all.
    let sapPost: Awaited<ReturnType<typeof postApprovedTransaction>> = null;
    if (updatedTransaction.partSource === 'sap') {
      if (isApplying) {
        sapPost = await postApprovedTransaction(id);
      } else if (isReversing) {
        sapPost = await cancelPostedTransaction(id);
      }
      // Re-read so the response carries the posting result the helper just wrote.
      if (sapPost) {
        const fresh = await StockTransaction.findById(id).lean() as any;
        if (fresh) {
          updatedTransaction.sapPostStatus = fresh.sapPostStatus;
          updatedTransaction.sapMaterialDocumentNumber = fresh.sapMaterialDocumentNumber;
          updatedTransaction.sapMaterialDocumentYear = fresh.sapMaterialDocumentYear;
          updatedTransaction.sapReversalStatus = fresh.sapReversalStatus;
          updatedTransaction.sapReversalDocumentNumber = fresh.sapReversalDocumentNumber;
          updatedTransaction.sapReversalDocumentYear = fresh.sapReversalDocumentYear;
          updatedTransaction.sapLastError = fresh.sapLastError;
        }
      }
    }

    // TypeScript cannot see that `applied` is assigned inside the withTransaction callback, so it
    // narrows it to `null` here. The existing code casts for the same reason; this keeps the cast in
    // one place and typed, rather than repeating `as any[]` at each use.
    const appliedChanges: AppliedInventoryChange[] = (applied as AppliedInventoryChange[] | null) ?? [];

    // Audit log (non-fatal — never fails the status change)
    try {
      const clientIP = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
      const userAgent = request.headers.get('user-agent') || '';
      const entityName = updatedTransaction.transactionNumber || `Transaction ${updatedTransaction._id.toString()}`;

      await createLogEntryServer({
        module: 'stock-transactions',
        entityId: updatedTransaction._id.toString(),
        entityName,
        action: 'status_change',
        actionDescription: `Changed status from "${oldStatus}" to "${status}"`,
        fieldsChanged: [
          {
            field: 'status',
            oldValue: oldStatus,
            newValue: status,
            fieldDisplayName: 'Status'
          },
          // The actual stock movement, one row per part. This was computed and then discarded, so
          // the log recorded that a status changed but never what it did to inventory — which is
          // precisely what an audit trail is for.
          ...appliedChanges.map((change) => ({
            field: `quantity.${change.partNumber}`,
            oldValue: change.previousQuantity,
            newValue: change.newQuantity,
            fieldDisplayName: `${change.partName || change.partNumber} quantity`
          }))
        ],
        // ⚠️ `metadata` on a log entry is a STRICT sub-document (models/LogTracking.ts:130): only
        // ipAddress, userAgent, sessionId, reason and relatedEntities survive. The
        // transactionType/totalAmount/itemsCount block that used to sit here was silently discarded
        // by Mongoose on every write and never reached the database. Field-level detail belongs in
        // `fieldsChanged` above, which is persisted — so that is where the quantities now go.
        metadata: {}
      }, user, { ipAddress: clientIP, userAgent });
    } catch (logError) {
      console.error('Error logging stock transaction status change:', logError);
    }

    if (applied) {
      console.log(`[INVENTORY] Applied ${(applied as any[]).length} change(s) for transaction ${updatedTransaction.transactionNumber}`);
    }

    // Response (shape unchanged from before)
    const response = serializeTransaction(updatedTransaction);

    const inventoryUpdate = applied
      ? {
          success: true,
          totalUpdated: (applied as any[]).length,
          totalFailed: 0,
          message: `Applied ${(applied as any[]).length} inventory change(s)`
        }
      : null;

    return NextResponse.json({
      success: true,
      data: { ...response, inventoryUpdate, sapPost },
      message: `Transaction status updated to ${status}`
    }, { status: 200 });

  }
});
