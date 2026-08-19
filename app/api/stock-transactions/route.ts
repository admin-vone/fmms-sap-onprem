import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/http/with-auth';
import { escapeRegex } from '@/lib/escape-regex';
import { capPageSize } from '@/lib/pagination';
import { getUserContext } from '@/lib/auth-helpers';
import mongoose from 'mongoose';
import { connectToDatabase } from '@/lib/mongodb';
import { createLogEntryServer, getActionDescription } from '@/lib/log-tracking';
import { pickClientWritableTransactionFields, SAP_REFERENCE_MAX_LENGTH } from '@/lib/constants/stock';
import StockTransaction from '@/models/StockTransaction';
import Part from '@/models/Part';


export const GET = withAuth(async ({ request, user }) => {
  {

    // Connect to MongoDB
    const { db } = await connectToDatabase();

    // Extract query parameters for filtering
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = capPageSize(searchParams.get('limit'), 20);
    const status = searchParams.get('status');
    const transactionType = searchParams.get('transactionType');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const search = searchParams.get('search');

    // Build query filter
    const filter: any = {};

    // Department-based filtering. A department admin sees transactions owned by their
    // department, plus transfers where their department is the source or destination
    // (so a destination admin can see incoming transfers awaiting their approval).
    const andConditions: any[] = [];
    if (user.accessLevel !== 'super_admin') {
      andConditions.push({
        $or: [
          { department: user.department },
          { sourceDepartment: user.department },
          { destinationDepartment: user.department },
        ],
      });
    }

    // Status filter
    if (status && status !== 'all') {
      filter.status = status;
    }

    // Transaction type filter
    if (transactionType && transactionType !== 'all') {
      filter.transactionType = transactionType;
    }

    // Date range filter
    if (startDate || endDate) {
      filter.transactionDate = {};
      if (startDate) {
        filter.transactionDate.$gte = new Date(startDate);
      }
      if (endDate) {
        filter.transactionDate.$lte = new Date(endDate);
      }
    }

    // Search filter (combined with department scoping via $and so the two $or
    // clauses do not overwrite each other).
    if (search) {
      andConditions.push({
        $or: [
          { transactionNumber: { $regex: escapeRegex(search), $options: 'i' } },
          { description: { $regex: escapeRegex(search), $options: 'i' } },
          { referenceNumber: { $regex: escapeRegex(search), $options: 'i' } },
          { recipient: { $regex: escapeRegex(search), $options: 'i' } },
          { supplier: { $regex: escapeRegex(search), $options: 'i' } },
          { assetName: { $regex: escapeRegex(search), $options: 'i' } },
          { workOrderNumber: { $regex: escapeRegex(search), $options: 'i' } },
          { 'items.partNumber': { $regex: escapeRegex(search), $options: 'i' } },
          { 'items.partName': { $regex: escapeRegex(search), $options: 'i' } }
        ],
      });
    }

    if (andConditions.length > 0) {
      filter.$and = andConditions;
    }

    // Calculate pagination
    const skip = (page - 1) * limit;

    // Fetch transactions with pagination
    const transactions = await StockTransaction.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    // Get total count for pagination
    const totalCount = await StockTransaction.countDocuments(filter);
    const totalPages = Math.ceil(totalCount / limit);

    // Transform data for frontend
    const transformedTransactions = transactions.map((transaction: any) => ({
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
      notes: transaction.notes,
      internalNotes: transaction.internalNotes,
      totalItems: transaction.totalItems,
      totalQuantity: transaction.totalQuantity,
      createdAt: transaction.createdAt,
      updatedAt: transaction.updatedAt,
      // SAP posting state — the list needs it to show whether a movement reached SAP, and
      // especially to surface `unknown`, which needs an operator to act.
      partSource: transaction.partSource,
      sapPostStatus: transaction.sapPostStatus,
      sapMaterialDocumentNumber: transaction.sapMaterialDocumentNumber,
      sapMaterialDocumentYear: transaction.sapMaterialDocumentYear,
      sapReversalStatus: transaction.sapReversalStatus,
      sapReversalDocumentNumber: transaction.sapReversalDocumentNumber,
      sapReversalDocumentYear: transaction.sapReversalDocumentYear,
      sapLastError: transaction.sapLastError
    }));

    // Pagination info
    const pagination = {
      currentPage: page,
      totalPages,
      totalCount,
      hasNext: page < totalPages,
      hasPrevious: page > 1
    };

    return NextResponse.json({
      success: true,
      data: {
        transactions: transformedTransactions,
        pagination
      },
      message: 'Stock transactions retrieved successfully'
    });

  }
}, { connect: false });

export const POST = withAuth(async ({ request, user }) => {
  {

    // Connect to MongoDB
    const { db } = await connectToDatabase();

    const body = await request.json();

    // Prepare transaction data with user context.
    //
    // The body is WHITELISTED, not spread-and-deleted. It used to be `{...body}` with only `id` and
    // `_id` removed, so `status` came through: a caller could POST a transaction already
    // `approved` (plus `approvedBy`/`approvedAt`), and because it never passed through
    // `[id]/status/route.ts`, `applyInventoryForTransaction` never ran — the ledger showed a goods
    // movement while `parts.quantity` was untouched and no `inventory_history` row existed. The same
    // body could set `sapPostStatus: 'posted'` + a document number, fabricating a SAP reference.
    // `status` is left to the model default ('pending'); approval happens only in the status route.
    const transactionData: any = {
      ...pickClientWritableTransactionFields(body),
      createdBy: user.id?.toString() || 'unknown',
      createdByName: user.name || 'Unknown User',
      department: user.department || 'Unknown',
      // Convert date string to Date object if needed
      transactionDate: body.transactionDate ? new Date(body.transactionDate) : new Date(),
    };

    // Two-party transfer rule: a department admin may only create a transfer OUT of
    // their own department (they own the source stock). Super admins are exempt.
    if (transactionData.transactionType === 'transfer' && user.accessLevel !== 'super_admin') {
      if (transactionData.sourceDepartment !== user.department) {
        return NextResponse.json(
          { success: false, message: 'You can only create transfers out of your own department' },
          { status: 403 }
        );
      }
    }

    // ── SAP-sourced transactions ────────────────────────────────────────────────────────────
    // A transaction is EITHER FMMS-sourced or SAP-sourced, never both: the two approval paths
    // share no code, so a half-and-half record would have no correct way to be approved.
    // Validated here, at the trust boundary, rather than discovered when the posting is built.
    if (transactionData.partSource === 'sap') {
      const items: any[] = Array.isArray(transactionData.items) ? transactionData.items : [];

      if (!['issue', 'receipt'].includes(transactionData.transactionType)) {
        return NextResponse.json(
          {
            success: false,
            message: 'Only issue and receipt transactions can use SAP parts — transfer, adjustment and scrap are not synced to SAP',
          },
          { status: 400 }
        );
      }
      if (items.length === 0) {
        return NextResponse.json(
          { success: false, message: 'A SAP transaction needs at least one item' },
          { status: 400 }
        );
      }

      const missing = items.filter(
        (item) => !item?.sapMaterial || !item?.sapPlant || !item?.sapStorageLocation || !(item?.sapOrderUnit || item?.sapBaseUnit)
      );
      if (missing.length > 0) {
        return NextResponse.json(
          {
            success: false,
            message: 'Every SAP item needs a material, plant, storage location and unit of measure. Re-pick the part from SAP Parts.',
          },
          { status: 400 }
        );
      }

      // TYJ's goods receipts are ALWAYS PO-referenced. Without the PO line the posting would go to
      // the wrong account assignment, so it is refused here rather than sent.
      if (transactionData.transactionType === 'receipt') {
        if (!transactionData.purchaseOrderNumber) {
          return NextResponse.json(
            { success: false, message: 'A SAP goods receipt needs a purchase order number' },
            { status: 400 }
          );
        }
        const noLine = items.filter((item) => !item?.sapPurchaseOrderItem);
        if (noLine.length > 0) {
          return NextResponse.json(
            { success: false, message: 'Every item on a SAP goods receipt needs its purchase order line item' },
            { status: 400 }
          );
        }
        // The vendor's delivery note or invoice number. TYJ's AP team matches it against the goods
        // receipt to release payment, and it is mandatory on their side — a receipt posted without
        // it is one they have to chase. The form enforces this too; this is the half that a
        // non-browser caller cannot skip.
        const vendorRef = String(transactionData.referenceNumber ?? '').trim();
        if (!vendorRef) {
          return NextResponse.json(
            {
              success: false,
              message: "A SAP goods receipt needs the vendor's delivery note or invoice number",
            },
            { status: 400 }
          );
        }
        if (vendorRef.length > SAP_REFERENCE_MAX_LENGTH) {
          // Refused rather than truncated: silently shortening the one value AP searches on would
          // leave FMMS and SAP showing different references with nothing to flag it.
          return NextResponse.json(
            {
              success: false,
              message: `The delivery note or invoice number cannot exceed ${SAP_REFERENCE_MAX_LENGTH} characters — SAP stores no more than that`,
            },
            { status: 400 }
          );
        }
      }
    } else if (Array.isArray(transactionData.items) && transactionData.items.some((item: any) => item?.sapMaterial)) {
      return NextResponse.json(
        { success: false, message: 'SAP parts cannot be mixed into an FMMS transaction — create a separate SAP transaction' },
        { status: 400 }
      );
    }

    // ── New parts introduced by a receipt ───────────────────────────────────────────────────────
    // The form lets a receipt bring in a part FMMS has never seen: the item then carries
    // partNumber/partName/category/sku/description and NO partId (the zod schema makes partId
    // optional and validates the new-part fields instead —
    // `components/stock-transactions/form-sections/stock-transaction-schema.ts:163-176`). But
    // `models/StockTransaction.ts:149` requires `items[].partId`, and nothing created the Part — so
    // the whole flow answered 400 "Part ID is required" and adding a part via a receipt was
    // impossible. Create the Part, then backfill the id.
    //
    // Quantity starts at 0 ON PURPOSE. Inventory is applied at APPROVAL by
    // `applyInventoryForTransaction` (lib/inventory-db.ts); seeding the received quantity here would
    // count it twice.
    //
    // Part creation and the transaction commit together in one session: a Part saved beside a failed
    // transaction is an orphan whose unique partNumber/sku would then reject the user's retry with a
    // confusing 409.
    const newPartItems: any[] = (Array.isArray(transactionData.items) ? transactionData.items : [])
      .filter((item: any) => !item?.partId && item?.partNumber && item?.sku && item?.category);

    let savedTransaction: any;

    if (newPartItems.length > 0 && transactionData.partSource !== 'sap') {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          for (const item of newPartItems) {
            const [createdPart] = await Part.create([{
              partNumber: item.partNumber,
              name: item.partName || item.partNumber,
              sku: item.sku,
              // No material code is captured for a hand-entered part; the part number is the closest
              // truthful value. FMMS parts are not matched against SAP (the SAP mirror is a separate
              // collection and a standalone module), so this does not create a false SAP link.
              materialCode: item.materialCode || item.partNumber,
              description: item.description,
              category: item.category,
              department: transactionData.department,
              supplier: transactionData.supplier || 'Unknown',
              unitPrice: item.unitCost ?? 0,
              quantity: 0,
              location: item.toLocation || transactionData.destinationLocation || '',
            }], { session });

            item.partId = createdPart._id.toString();
          }

          const transaction = new StockTransaction(transactionData);
          savedTransaction = await transaction.save({ session });
        });
      } finally {
        await session.endSession();
      }
    } else {
      const transaction = new StockTransaction(transactionData);
      savedTransaction = await transaction.save();
    }

    // Log the transaction creation
    try {
      const clientIP = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'unknown';
      const userAgent = request.headers.get('user-agent') || '';
      
      const entityName = savedTransaction.transactionNumber || `Transaction ${savedTransaction._id.toString()}`;
      const actionDescription = getActionDescription('create', entityName, 'stock-transactions');
      
      await createLogEntryServer({
        module: 'stock-transactions',
        entityId: savedTransaction._id.toString(),
        entityName: entityName,
        action: 'create',
        actionDescription,
        // One entry per item, so the log says WHAT was requested and how much — not just that a
        // transaction with "1 item" appeared. Creation moves no stock, hence oldValue null.
        fieldsChanged: (savedTransaction.items || []).map((item: any) => ({
          field: `item.${item.partNumber}`,
          oldValue: null,
          newValue: item.quantity,
          fieldDisplayName: `${item.partName || item.partNumber} quantity requested`
        })),
        // ⚠️ `metadata` is a STRICT sub-document (models/LogTracking.ts:130) — only ipAddress,
        // userAgent, sessionId, reason and relatedEntities persist. The transactionType/totalAmount/
        // itemsCount block previously written here was dropped by Mongoose on every write. Anything
        // that must be recorded goes in `fieldsChanged` above, which is stored.
        metadata: {}
      }, user, {
        ipAddress: clientIP,
        userAgent: userAgent
      });
    } catch (logError) {
      console.error('Error logging stock transaction creation:', logError);
      // Don't fail the main operation if logging fails
    }

    // Transform response data
    const response = {
      id: savedTransaction._id.toString(),
      transactionNumber: savedTransaction.transactionNumber,
      transactionType: savedTransaction.transactionType,
      transactionDate: savedTransaction.transactionDate,
      referenceNumber: savedTransaction.referenceNumber,
      description: savedTransaction.description,
      materialCode: savedTransaction.materialCode,
      purchaseOrderNumber: savedTransaction.purchaseOrderNumber,
      vendorName: savedTransaction.vendorName,
      vendorContact: savedTransaction.vendorContact,
      sourceLocation: savedTransaction.sourceLocation,
      destinationLocation: savedTransaction.destinationLocation,
      sourceDepartment: savedTransaction.sourceDepartment,
      destinationDepartment: savedTransaction.destinationDepartment,
      supplier: savedTransaction.supplier,
      recipient: savedTransaction.recipient,
      recipientType: savedTransaction.recipientType,
      assetId: savedTransaction.assetId,
      assetName: savedTransaction.assetName,
      workOrderId: savedTransaction.workOrderId,
      workOrderNumber: savedTransaction.workOrderNumber,
      items: savedTransaction.items,
      partSource: savedTransaction.partSource,
      totalAmount: savedTransaction.totalAmount,
      currency: savedTransaction.currency,
      createdBy: savedTransaction.createdBy,
      createdByName: savedTransaction.createdByName,
      department: savedTransaction.department,
      approvedBy: savedTransaction.approvedBy,
      approvedByName: savedTransaction.approvedByName,
      approvedAt: savedTransaction.approvedAt,
      status: savedTransaction.status,
      notes: savedTransaction.notes,
      internalNotes: savedTransaction.internalNotes,
      totalItems: savedTransaction.totalItems,
      totalQuantity: savedTransaction.totalQuantity,
      createdAt: savedTransaction.createdAt,
      updatedAt: savedTransaction.updatedAt
    };

    return NextResponse.json({
      success: true,
      data: response,
      message: 'Stock transaction created successfully'
    }, { status: 201 });

  }
});