import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { getUserContext } from '@/lib/auth-helpers';
import { connectToDatabase } from '@/lib/mongodb';
import mongoose from 'mongoose';
import { createLogEntryServer, getActionDescription, generateFieldChanges } from '@/lib/log-tracking';
import { pickClientWritableTransactionFields, isAppliedStatus } from '@/lib/constants/stock';
import StockTransaction from '@/models/StockTransaction';


export const GET = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  {

    const { id } = await context.params;
    
    // Validate ObjectId format
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: 'Invalid transaction ID format' },
        { status: 400 }
      );
    }

    // Connect to MongoDB
    await connectToDatabase();

    // Find the transaction
    const transaction = await StockTransaction.findById(id);
    if (!transaction) {
      return NextResponse.json(
        { success: false, message: 'Stock transaction not found' },
        { status: 404 }
      );
    }

    // Check permissions - users can view transactions their own department is a party to.
    //
    // `user.accessLevel === 'department_admin'` used to be a STANDALONE grant, so any department
    // admin could read any other department's transaction. The department must match — but a
    // transfer has more than one party, and the two-party workflow requires the DESTINATION
    // department's admin to open an incoming transfer in order to approve it
    // (see canManageTransaction in ./status/route.ts), so source and destination both count.
    const parties = [
      transaction.department,
      (transaction as any).sourceDepartment,
      (transaction as any).destinationDepartment,
    ].filter(Boolean);

    const isAuthorized = user.accessLevel === 'super_admin' || parties.includes(user.department);

    if (!isAuthorized) {
      return NextResponse.json(
        { success: false, message: 'Unauthorized - Insufficient permissions' },
        { status: 403 }
      );
    }

    // Format response
    const response = {
      id: transaction._id.toString(),
      transactionNumber: transaction.transactionNumber,
      transactionType: transaction.transactionType,
      transactionDate: transaction.transactionDate,
      referenceNumber: transaction.referenceNumber,
      description: transaction.description,
      materialCode: transaction.materialCode,
      purchaseOrderNumber: transaction.purchaseOrderNumber,
      vendorName: transaction.vendorName,
      vendorContact: transaction.vendorContact,
      sourceLocation: transaction.sourceLocation,
      destinationLocation: transaction.destinationLocation,
      sourceDepartment: transaction.sourceDepartment,
      destinationDepartment: transaction.destinationDepartment,
      supplier: transaction.supplier,
      recipient: transaction.recipient,
      recipientType: transaction.recipientType,
      assetId: transaction.assetId,
      assetName: transaction.assetName,
      workOrderId: transaction.workOrderId,
      workOrderNumber: transaction.workOrderNumber,
      items: transaction.items,
      totalAmount: transaction.totalAmount,
      currency: transaction.currency,
      createdBy: transaction.createdBy,
      createdByName: transaction.createdByName,
      department: transaction.department,
      approvedBy: transaction.approvedBy,
      approvedByName: transaction.approvedByName,
      approvedAt: transaction.approvedAt,
      status: transaction.status,
      priority: transaction.priority,
      attachments: transaction.attachments,
      notes: transaction.notes,
      internalNotes: transaction.internalNotes,
      totalItems: transaction.totalItems,
      totalQuantity: transaction.totalQuantity,
      createdAt: transaction.createdAt,
      updatedAt: transaction.updatedAt
    };

    return NextResponse.json({
      success: true,
      data: response,
      message: 'Stock transaction retrieved successfully'
    }, { status: 200 });

  }
});

export const DELETE = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  {

    const { id } = await context.params;
    
    // Validate ObjectId format
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: 'Invalid transaction ID format' },
        { status: 400 }
      );
    }

    // Connect to MongoDB
    await connectToDatabase();

    // Find the transaction
    const transaction = await StockTransaction.findById(id);
    if (!transaction) {
      return NextResponse.json(
        { success: false, message: 'Stock transaction not found' },
        { status: 404 }
      );
    }

    // Check delete permissions - Only super admin can delete transactions
    let canDelete = false;
    
    if (user.accessLevel === 'super_admin') {
      // Super admin can delete any transaction (full control)
      canDelete = true;
    }
    // Only super admin can delete transactions (no department admin access)

    if (!canDelete) {
      return NextResponse.json(
        { success: false, message: 'Unauthorized - Only super administrators can delete transactions' },
        { status: 403 }
      );
    }

    // An applied transaction cannot be deleted — it has moved real stock.
    //
    // This used to be a `console.warn` and nothing else, so a super admin could delete an approved
    // transaction: the stock was never returned and the `inventory_history` row survived pointing at
    // a transaction number that no longer existed, leaving an entry in the part's history that
    // cannot be opened. The confirm dialog already promises the user that only draft and pending
    // transactions can be deleted — this makes the server agree with it.
    //
    // Cancelling is the supported way to undo a movement: it reverses the inventory atomically and
    // keeps both the record and its audit trail.
    if (isAppliedStatus(transaction.status)) {
      return NextResponse.json(
        {
          success: false,
          message:
            'This transaction has already moved stock and cannot be deleted. Cancel it instead — that returns the stock and keeps the audit trail.',
        },
        { status: 400 }
      );
    }

    // Store transaction details before deletion for logging
    const entityName = transaction.transactionNumber || `Transaction ${transaction._id.toString()}`;
    const transactionDetails = {
      transactionType: transaction.transactionType,
      totalAmount: transaction.totalAmount,
      itemsCount: transaction.items?.length || 0,
      status: transaction.status
    };

    // Delete the transaction
    await StockTransaction.findByIdAndDelete(id);

    // Log the transaction deletion
    try {
      const clientIP = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
      const userAgent = request.headers.get('user-agent') || '';
      
      const actionDescription = getActionDescription('delete', entityName, 'stock-transactions');
      
      await createLogEntryServer({
        module: 'stock-transactions',
        entityId: id,
        entityName: entityName,
        action: 'delete',
        actionDescription,
        fieldsChanged: [],
        metadata: transactionDetails
      }, user, {
        ipAddress: clientIP,
        userAgent: userAgent
      });
    } catch (logError) {
      console.error('Error logging stock transaction deletion:', logError);
      // Don't fail the main operation if logging fails
    }

    return NextResponse.json({
      success: true,
      message: `Stock transaction ${entityName} deleted successfully`
    }, { status: 200 });

  }
});

export const PUT = withAuth<{ params: Promise<{ id: string }> }>(async ({ request, user, context }) => {
  {

    const { id } = await context.params;
    
    // Validate ObjectId format
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, message: 'Invalid transaction ID format' },
        { status: 400 }
      );
    }
    
    const body = await request.json();

    // Connect to MongoDB
    await connectToDatabase();

    // Find the transaction
    const transaction = await StockTransaction.findById(id);
    if (!transaction) {
      return NextResponse.json(
        { success: false, message: 'Stock transaction not found' },
        { status: 404 }
      );
    }

    // Check permissions — same rule as the GET at :42-48, and for the same reason.
    //
    // `user.accessLevel === 'department_admin'` was a STANDALONE grant here, so ANY department admin
    // could write ANY other department's transaction. The GET in this file had that grant removed
    // and carries the explanation; the PUT kept it. Combined with the mass assignment below, a
    // Production admin could set a Maintenance transaction's `status` to `approved`.
    //
    // Source and destination both count because a transfer has more than one party and the
    // two-party workflow needs the DESTINATION admin to act on an incoming transfer
    // (see canManageTransaction in ./status/route.ts).
    const parties = [
      transaction.department,
      (transaction as any).sourceDepartment,
      (transaction as any).destinationDepartment,
    ].filter(Boolean);

    const isAuthorized = user.accessLevel === 'super_admin' || parties.includes(user.department);

    if (!isAuthorized) {
      return NextResponse.json(
        { success: false, message: 'Unauthorized - Insufficient permissions' },
        { status: 403 }
      );
    }

    // Prevent editing if transaction is completed or approved (unless super admin)
    if ((transaction.status === 'completed' || transaction.status === 'approved') && user.accessLevel !== 'super_admin') {
      return NextResponse.json(
        { success: false, message: 'Cannot edit transaction - Transaction is already approved or completed' },
        { status: 400 }
      );
    }

    // Prepare update data.
    //
    // WHITELISTED, not spread-and-deleted. The delete-list below used to name `approvedBy`,
    // `approvedByName` and `approvedAt` under the comment "Approval should be done through status
    // update" — while leaving `status`, the field that actually performs the approval, writable. It
    // also left every `sap*` field writable (flipping `unknown` → `failed` is precisely the state
    // `./sap/route.ts:73` requires before it will re-post, and SAP does not deduplicate goods
    // movements) and left `createdBy`/`createdByName`/`department` writable, so a caller could move
    // a transaction into another department's scope.
    //
    // Status changes go through `./status/route.ts`, which is where the atomic claim-once approval
    // and the SAP posting hook live.
    const updateData: Record<string, unknown> = {
      ...pickClientWritableTransactionFields(body),
      updatedAt: new Date()
    };

    // ── Once inventory has been applied, the ITEMS are frozen ───────────────────────────────────
    //
    // A super admin is exempt from the edit block above, and `reverseInventoryForTransaction`
    // (`lib/inventory-db.ts`) computes its reversal from the item quantities as they stand AT
    // CANCELLATION TIME — not from what was actually applied at approval. So editing an approved
    // transaction and then cancelling it INVENTS STOCK: approve at 4 (−4 applied), edit to 40,
    // cancel (+40 returned) leaves 36 units that never existed. Shrinking a receipt the same way
    // destroys stock instead.
    //
    // Metadata stays editable — a typo in a description is not worth forcing a cancel-and-recreate,
    // which would move real stock twice. Only the fields that drive inventory are frozen.
    //
    // REFUSED, not silently dropped: the edit form always resubmits `items`, so a quiet strip would
    // report "updated successfully" while the quantity the user typed was discarded. That is the
    // fake-success class this repo has been bitten by, so an ACTUAL change is a 400 and an unchanged
    // resubmission passes through untouched.
    if (isAppliedStatus(transaction.status)) {
      // Everything `reverseInventoryForTransaction` reads is frozen — not just the quantities.
      //
      // It derives the reversal from `transactionType` (`lib/inventory-db.ts:296`) and, for a
      // transfer, from `sourceDepartment`/`destinationDepartment` (`:250-261`). Freezing only the
      // items would have left two more ways to break the same invariant:
      //   • approve an ISSUE of 4 (−4 applied), switch the type to `receipt`, cancel → the reversal
      //     computes −4 again and takes ANOTHER 4 instead of giving 4 back;
      //   • change a transfer's destination after approval → the reversal credits the wrong
      //     department's part, so one part is short and another is over.
      const reversalShape = (t: any) =>
        JSON.stringify({
          type: String(t?.transactionType ?? ''),
          source: String(t?.sourceDepartment ?? ''),
          destination: String(t?.destinationDepartment ?? ''),
          // Sorted on partId AND quantity so the comparison is order-independent even when the same
          // part appears on the transaction twice.
          items: (Array.isArray(t?.items) ? t.items : [])
            .map((i: any) => ({ partId: String(i?.partId ?? ''), quantity: Number(i?.quantity ?? 0) }))
            .sort((a: any, b: any) => a.partId.localeCompare(b.partId) || a.quantity - b.quantity),
        });

      // Compare only against fields the caller actually sent, so an edit that omits them (a notes-only
      // PATCH-style save) is not judged against empty values.
      const submitted = {
        transactionType: body.transactionType ?? transaction.transactionType,
        sourceDepartment: body.sourceDepartment ?? transaction.sourceDepartment,
        destinationDepartment: body.destinationDepartment ?? transaction.destinationDepartment,
        items: body.items ?? transaction.items,
      };

      if (reversalShape(submitted) !== reversalShape(transaction)) {
        return NextResponse.json(
          {
            success: false,
            message:
              'This transaction has already moved stock, so its items, quantities, type and departments cannot be changed. Cancel it to return the stock, then create a corrected transaction.',
          },
          { status: 400 }
        );
      }

      delete updateData.items;
      delete updateData.transactionType;
      delete updateData.sourceDepartment;
      delete updateData.destinationDepartment;
      delete updateData.totalAmount;
      delete updateData.partSource;
    }

    // Once SAP holds the document, its Reference is fixed there and cannot be edited from here.
    // Letting it change would leave FMMS showing one vendor document and SAP another, with nothing
    // to flag the divergence — and this is the value TYJ's AP team searches on to release payment.
    // Deliberately keyed on a CONFIRMED post, so a failed posting can still be corrected and retried.
    if (transaction.sapPostStatus === 'posted' && updateData.referenceNumber !== undefined
        && String(updateData.referenceNumber).trim() !== String(transaction.referenceNumber ?? '').trim()) {
      return NextResponse.json(
        {
          success: false,
          message:
            'This receipt is already posted to SAP, so its delivery note / invoice number cannot be changed. Cancel it to reverse the posting, then create a corrected receipt.',
        },
        { status: 400 }
      );
    }

    // Store original transaction data for field change comparison
    const originalData = transaction.toObject();

    // Update the transaction
    const updatedTransaction = await StockTransaction.findByIdAndUpdate(
      id,
      updateData,
      { new: true, runValidators: true }
    );

    // Log the transaction update
    try {
      const clientIP = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
      const userAgent = request.headers.get('user-agent') || '';
      
      const entityName = updatedTransaction.transactionNumber || `Transaction ${updatedTransaction._id.toString()}`;
      const actionDescription = getActionDescription('update', entityName, 'stock-transactions');
      
      // Generate field changes
      const fieldsChanged = generateFieldChanges(originalData, updatedTransaction.toObject(), {
        'transactionType': 'Transaction Type',
        'transactionDate': 'Transaction Date',
        'description': 'Description',
        'sourceLocation': 'Source Location',
        'destinationLocation': 'Destination Location',
        'supplier': 'Supplier',
        'recipient': 'Recipient',
        'totalAmount': 'Total Amount',
        'status': 'Status',
        'notes': 'Notes',
        'internalNotes': 'Internal Notes'
      });
      
      await createLogEntryServer({
        module: 'stock-transactions',
        entityId: updatedTransaction._id.toString(),
        entityName: entityName,
        action: 'update',
        actionDescription,
        fieldsChanged,
        metadata: {
          transactionType: updatedTransaction.transactionType,
          totalAmount: updatedTransaction.totalAmount,
          itemsCount: updatedTransaction.items?.length || 0,
          status: updatedTransaction.status
        }
      }, user, {
        ipAddress: clientIP,
        userAgent: userAgent
      });
    } catch (logError) {
      console.error('Error logging stock transaction update:', logError);
      // Don't fail the main operation if logging fails
    }

    // Format response
    const response = {
      id: updatedTransaction._id.toString(),
      transactionNumber: updatedTransaction.transactionNumber,
      transactionType: updatedTransaction.transactionType,
      transactionDate: updatedTransaction.transactionDate,
      referenceNumber: updatedTransaction.referenceNumber,
      description: updatedTransaction.description,
      materialCode: updatedTransaction.materialCode,
      purchaseOrderNumber: updatedTransaction.purchaseOrderNumber,
      vendorName: updatedTransaction.vendorName,
      vendorContact: updatedTransaction.vendorContact,
      sourceLocation: updatedTransaction.sourceLocation,
      destinationLocation: updatedTransaction.destinationLocation,
      sourceDepartment: updatedTransaction.sourceDepartment,
      destinationDepartment: updatedTransaction.destinationDepartment,
      supplier: updatedTransaction.supplier,
      recipient: updatedTransaction.recipient,
      recipientType: updatedTransaction.recipientType,
      assetId: updatedTransaction.assetId,
      assetName: updatedTransaction.assetName,
      workOrderId: updatedTransaction.workOrderId,
      workOrderNumber: updatedTransaction.workOrderNumber,
      items: updatedTransaction.items,
      totalAmount: updatedTransaction.totalAmount,
      currency: updatedTransaction.currency,
      createdBy: updatedTransaction.createdBy,
      createdByName: updatedTransaction.createdByName,
      department: updatedTransaction.department,
      approvedBy: updatedTransaction.approvedBy,
      approvedByName: updatedTransaction.approvedByName,
      approvedAt: updatedTransaction.approvedAt,
      status: updatedTransaction.status,
      priority: updatedTransaction.priority,
      attachments: updatedTransaction.attachments,
      notes: updatedTransaction.notes,
      internalNotes: updatedTransaction.internalNotes,
      totalItems: updatedTransaction.totalItems,
      totalQuantity: updatedTransaction.totalQuantity,
      createdAt: updatedTransaction.createdAt,
      updatedAt: updatedTransaction.updatedAt
    };

    return NextResponse.json({
      success: true,
      data: response,
      message: 'Stock transaction updated successfully'
    }, { status: 200 });

  }
});
