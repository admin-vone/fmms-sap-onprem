import * as z from "zod";
import { SAP_REFERENCE_MAX_LENGTH } from "@/lib/constants/stock";

// Form validation schema with business rules
export const stockTransactionFormSchema = z.object({
  transactionType: z.enum(['receipt', 'issue', 'transfer', 'adjustment', 'scrap'], {
    required_error: "Transaction type is required",
    invalid_type_error: "Please select a valid transaction type",
  }),
  transactionDate: z.date({
    required_error: "Transaction date is required",
    invalid_type_error: "Please select a valid date",
  }).refine((date) => {
    // Compare CALENDAR DAYS, not instants — the client half of the bug fixed in
    // models/StockTransaction.ts. The date is submitted date-only and persisted as UTC MIDNIGHT,
    // so reading it back in a timezone ahead of UTC yields an instant later the same day
    // (a UTC-midnight date reads as 05:30 in IST, 08:00 in Singapore). An instant-level
    // `date <= new Date()` therefore called the record's OWN date "in the future" when you
    // reopened it to edit early in the day, leaving the form permanently invalid so the
    // Update button silently did nothing.
    const day = new Date(date.getFullYear(), date.getMonth(), date.getDate())
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    return day <= today
  }, {
    message: "Transaction date cannot be in the future",
  }),
  description: z.string()
    .min(1, "Description is required")
    .min(10, "Description must be at least 10 characters")
    .max(500, "Description cannot exceed 500 characters"),
  
  // New vendor and procurement fields
  materialCode: z.string()
    .max(50, "Material code cannot exceed 50 characters")
    .optional(),
  purchaseOrderNumber: z.string()
    .max(50, "Purchase order number cannot exceed 50 characters")
    .optional(),
  // The vendor's delivery note OR invoice number, whichever they supplied with the goods. Posted to
  // SAP as the material document Reference on a goods receipt, where TYJ's AP team reads it for the
  // payment process (their SAP team, 6 Aug 2026). Capped at 16 because that is the width of the
  // field it lands in — a longer value would be truncated or rejected on their side, so it is
  // refused here where the user can see it.
  referenceNumber: z.string()
    .max(SAP_REFERENCE_MAX_LENGTH, `Reference cannot exceed ${SAP_REFERENCE_MAX_LENGTH} characters`)
    .optional(),
  vendorName: z.string()
    .max(200, "Vendor name cannot exceed 200 characters")
    .optional(),
  vendorContact: z.string()
    .max(100, "Vendor contact cannot exceed 100 characters")
    .optional(),
    
  sourceLocation: z.string()
    .max(200, "Source location cannot exceed 200 characters")
    .optional(),
  destinationLocation: z.string()
    .max(200, "Destination location cannot exceed 200 characters")
    .optional(),
  sourceDepartment: z.string()
    .max(100, "Source department cannot exceed 100 characters")
    .optional(),
  destinationDepartment: z.string()
    .max(100, "Destination department cannot exceed 100 characters")
    .optional(),
  supplier: z.string()
    .max(200, "Supplier name cannot exceed 200 characters")
    .optional(),
  recipient: z.string()
    .max(200, "Recipient name cannot exceed 200 characters")
    .optional(),
  recipientType: z.enum(['employee', 'department', 'work_order', 'asset', 'other'], {
    invalid_type_error: "Please select a valid recipient type",
  }).optional(),
  assetId: z.string().optional(),
  assetName: z.string()
    .max(200, "Asset name cannot exceed 200 characters")
    .optional(),
  workOrderId: z.string().optional(),
  workOrderNumber: z.string()
    .max(50, "Work order number cannot exceed 50 characters")
    .optional(),
  items: z.array(z.object({
    partId: z.string().optional(), // Made optional for new parts in receipt transactions
    partNumber: z.string()
      .min(1, "Part number is required")
      .max(50, "Part number cannot exceed 50 characters"),
    partName: z.string()
      .min(1, "Part name is required")
      .max(200, "Part name cannot exceed 200 characters"),
    quantity: z.number({
      required_error: "Quantity is required",
      invalid_type_error: "Quantity must be a valid number",
    })
      .min(0.01, "Quantity must be greater than 0")
      .max(999999, "Quantity cannot exceed 999,999"),
    unitCost: z.number({
      invalid_type_error: "Unit cost must be a valid number",
    })
      .min(0, "Unit cost cannot be negative")
      .max(999999, "Unit cost cannot exceed $999,999")
      .optional(),
    totalCost: z.number({
      invalid_type_error: "Total cost must be a valid number",
    })
      .min(0, "Total cost cannot be negative")
      .optional(),
    fromLocation: z.string()
      .max(200, "From location cannot exceed 200 characters")
      .optional(),
    toLocation: z.string()
      .max(200, "To location cannot exceed 200 characters")
      .optional(),
    notes: z.string()
      .max(500, "Notes cannot exceed 500 characters")
      .optional(),
    // Fields for new part creation (receipt transactions)
    category: z.string()
      .max(100, "Category cannot exceed 100 characters")
      .optional(),
    department: z.string()
      .max(100, "Department cannot exceed 100 characters")
      .optional(),
    supplier: z.string()
      .max(200, "Supplier cannot exceed 200 characters")
      .optional(),
    description: z.string()
      .max(500, "Description cannot exceed 500 characters")
      .optional(),
    sku: z.string()
      .max(50, "SKU cannot exceed 50 characters")
      .optional(),
    materialCode: z.string()
      .max(50, "Material code cannot exceed 50 characters")
      .optional(),
    // ─── SAP facts, snapshotted when the row is picked from SAP Parts ───
    // Present only on a SAP-sourced transaction. Never re-derived at posting time.
    sapMaterial: z.string().max(50).optional(),
    sapPlant: z.string().max(10).optional(),
    sapStorageLocation: z.string().max(10).optional(),
    sapBaseUnit: z.string().max(10).optional(),
    // The unit the posted quantity is expressed in — a PO-referenced receipt uses the PO line's
    // ORDER unit, which is not always the material's base unit.
    sapOrderUnit: z.string().max(10).optional(),
    sapPurchaseOrderItem: z.string().max(10).optional(),
  }))
    .min(1, "At least one item is required")
    .max(50, "Cannot exceed 50 items per transaction"),
  /** Which catalogue the items came from. One source per transaction, never mixed. */
  partSource: z.enum(['fmms', 'sap']).optional(),
  priority: z.enum(['low', 'normal', 'high', 'urgent'], {
    required_error: "Priority is required",
    invalid_type_error: "Please select a valid priority",
  }),
  notes: z.string()
    .max(1000, "Notes cannot exceed 1000 characters")
    .optional(),
  internalNotes: z.string()
    .max(1000, "Internal notes cannot exceed 1000 characters")
    .optional(),
}).refine((data) => {
  // Business rule: Receipt transactions must have a supplier
  if (data.transactionType === 'receipt' && !data.supplier) {
    return false;
  }
  return true;
}, {
  message: "Supplier is required for receipt transactions",
  path: ["supplier"],
}).refine((data) => {
  // Business rule: For receipt transactions, each item must have either partId (existing part) OR complete new part info
  if (data.transactionType === 'receipt') {
    for (let i = 0; i < data.items.length; i++) {
      const item = data.items[i];
      const hasExistingPart = item.partId && item.partId.trim().length > 0;
      const hasNewPartInfo = item.category && item.sku && item.description;
      
      if (!hasExistingPart && !hasNewPartInfo) {
        return false;
      }
    }
  }
  return true;
}, {
  message: "For receipt transactions, each item must either be an existing part or have complete new part information (category, SKU, description)",
  path: ["items"],
}).refine((data) => {
  // Business rule: For non-receipt transactions, each item must have partId (existing part)
  if (data.transactionType !== 'receipt') {
    for (let i = 0; i < data.items.length; i++) {
      const item = data.items[i];
      if (!item.partId || item.partId.trim().length === 0) {
        return false;
      }
    }
  }
  return true;
}, {
  message: "For non-receipt transactions, you must select existing parts from inventory",
  path: ["items"],
}).refine((data) => {
  // Business rule: Issue transactions must have a recipient or destination
  if (data.transactionType === 'issue' && !data.recipient && !data.destinationLocation) {
    return false;
  }
  return true;
}, {
  message: "Recipient or destination location is required for issue transactions",
  path: ["recipient"],
}).refine((data) => {
  // Business rule: Transfer transactions must have both source and destination
  if (data.transactionType === 'transfer' && 
      (!data.sourceLocation || !data.destinationLocation)) {
    return false;
  }
  return true;
}, {
  message: "Both source and destination locations are required for transfer transactions",
  path: ["destinationLocation"],
}).refine((data) => {
  // Business rule: Source and destination cannot be the same for transfers
  if (data.transactionType === 'transfer' && 
      data.sourceLocation === data.destinationLocation) {
    return false;
  }
  return true;
}, {
  message: "Source and destination locations must be different",
  path: ["destinationLocation"],
}).refine((data) => {
  // Business rule: Transfers move stock between departments — both must be chosen
  if (data.transactionType === 'transfer' &&
      (!data.sourceDepartment || !data.destinationDepartment)) {
    return false;
  }
  return true;
}, {
  message: "Both source and destination departments are required for transfer transactions",
  path: ["sourceDepartment"],
}).refine((data) => {
  // Business rule: A transfer cannot stay inside one department
  if (data.transactionType === 'transfer' &&
      data.sourceDepartment === data.destinationDepartment) {
    return false;
  }
  return true;
}, {
  message: "Source and destination departments must be different",
  path: ["destinationDepartment"],
}).refine((data) => {
  // SAP stock only moves by goods issue or goods receipt. Transfer, adjustment and scrap are
  // contractually out of scope, so they are blocked here rather than silently diverging from SAP.
  if (data.partSource === 'sap') {
    return data.transactionType === 'issue' || data.transactionType === 'receipt';
  }
  return true;
}, {
  message: "SAP parts can only be issued or received — transfer, adjustment and scrap are not sent to SAP",
  path: ["transactionType"],
}).superRefine((data, ctx) => {
  // TYJ's goods receipts are ALWAYS posted against a purchase order line. Without it the posting
  // would land on the wrong account assignment, so the form refuses to submit instead.
  //
  // These are TWO rules on two different fields, and they must stay that way. A single refinement
  // covering both reported at path ["purchaseOrderNumber"], so leaving a PO line item blank put the
  // error under the PO Number field — in a different section, and already correctly filled — while
  // the field actually at fault showed nothing at all. Mirrors the server, which has always checked
  // them separately (app/api/stock-transactions/route.ts:253 and :259).
  if (data.partSource !== 'sap' || data.transactionType !== 'receipt') return;

  if (!data.purchaseOrderNumber) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "A SAP goods receipt needs a purchase order number",
      path: ["purchaseOrderNumber"],
    });
  }

  data.items.forEach((item, index) => {
    if (!item.sapPurchaseOrderItem || item.sapPurchaseOrderItem.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Enter this item's purchase order line item — SAP needs it on a goods receipt",
        path: ["items", index, "sapPurchaseOrderItem"],
      });
    }
  });
}).refine((data) => {
  // TYJ's AP team matches the vendor's document against the goods receipt to release payment, and
  // the field is mandatory on their side during the receipt process. A receipt that reaches SAP
  // without it is one they have to chase afterwards, so the form refuses to submit instead.
  // Goods issues and FMMS-sourced receipts are deliberately untouched — neither goes near AP.
  if (data.partSource === 'sap' && data.transactionType === 'receipt') {
    return !!data.referenceNumber && data.referenceNumber.trim().length > 0;
  }
  return true;
}, {
  message: "Enter the vendor's delivery note or invoice number — SAP requires it on a goods receipt",
  path: ["referenceNumber"],
});

export type FormData = z.infer<typeof stockTransactionFormSchema>;
