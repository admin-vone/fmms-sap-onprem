"use client";

import { useState, useEffect, useMemo } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { toast } from "sonner";

import type { StockTransactionFormData, StockTransactionItem } from "@/types/stock-transaction";
import type { Part } from "@/types/part";
import type { Location } from "@/types/location";
import type { Asset } from "@/types/asset";
import type { Employee } from "@/types/employee";
import type { Ticket } from "@/types/ticket";

import { useAssets } from "@/hooks/use-assets-query";
import { useAuthStore } from "@/stores/auth-store";
import { useDepartments } from "@/hooks/use-departments";
import { useParts } from "@/hooks/use-parts";
import { useLocationsQuery } from "@/hooks/use-locations-query";
import { useEmployees } from "@/hooks/use-employees-query";
import { useDebounce } from "@/hooks/use-debounce";
import { useSapStock, useSapEnabled } from "@/hooks/use-sap-stock";
import type { SapStockRowView } from "@/lib/sap-stock-api";
import { MAX_PAGE_SIZE } from "@/lib/pagination";
import { ticketsApi } from "@/lib/tickets-api";
import { stockTransactionFormSchema, type FormData } from "@/components/stock-transactions/form-sections/stock-transaction-schema";

interface UseStockTransactionFormArgs {
  initialData?: Partial<StockTransactionFormData>;
  onSubmit: (data: StockTransactionFormData) => Promise<void>;
}

export function useStockTransactionForm({ initialData, onSubmit }: UseStockTransactionFormArgs) {
  const { user } = useAuthStore();
  const { data: departmentsData, isLoading: isLoadingDepartments } = useDepartments();

  // Server data comes from React Query, not a store. `parts` carries `staleTime: 0` (see
  // hooks/use-parts.ts): the stock-availability check below reads `part.quantity`, so it must never
  // validate against a cached quantity.
  const employeeParams = useMemo(
    () => ({
      limit: MAX_PAGE_SIZE,
      // Non-super-admins only ever see their own department's employees.
      ...(user?.accessLevel !== 'super_admin' && user?.department
        ? { department: user.department }
        : {}),
    }),
    [user?.accessLevel, user?.department]
  );

  // Dropdowns need every asset, so this pages through the list.
  const { assets } = useAssets({ fetchAll: true });
  const { data: partsData } = useParts();
  const { data: locationsData } = useLocationsQuery();
  const { data: employeesData } = useEmployees(employeeParams);

  /**
   * Which catalogue the items come from. One source per transaction, never mixed: the two approval
   * paths share no code, so a half-and-half transaction would have no correct way to be approved.
   * Locked once the first item is filled in (see `partSourceLocked`).
   */
  /*
   * Seeded from the record being edited, NOT hardcoded to 'fmms'.
   *
   * It used to default to 'fmms' on every mount while the submit handler stamped that state over
   * the payload — so editing a still-pending SAP transaction (to fix a typo, say) silently rewrote
   * `partSource` to 'fmms'. The SAP badge vanished and, on approval, `status/route.ts` saw a
   * non-SAP transaction and never posted it: FMMS recorded the goods movement and SAP was never
   * told, with no error anywhere.
   */
  const [partSource, setPartSource] = useState<'fmms' | 'sap'>(initialData?.partSource ?? 'fmms');
  const { data: sapEnabled } = useSapEnabled();
  // Only fetched when the SAP source is actually selected — the FMMS flow costs nothing extra.
  // `dir`, not `order`: the query schema rejects unrecognised keys outright, so a wrong parameter
  // name is a 400 and an empty picker, not a silently ignored sort.
  /**
   * SAP part picker search. SG20/5009 holds ~967 materials and the page cap is 100, so a
   * client-side filter over the loaded page can only ever find the first 100 alphabetically —
   * everything after that is unreachable. Searching server-side keeps the whole catalogue findable
   * while still transferring one page at a time.
   */
  const [partSearch, setPartSearch] = useState("");
  const debouncedPartSearch = useDebounce(partSearch, 300);
  const { data: sapStock } = useSapStock(
    `limit=100&sort=material&dir=asc${debouncedPartSearch ? `&search=${encodeURIComponent(debouncedPartSearch)}` : ''}`,
    partSource === 'sap',
  );

  const parts: Part[] = partsData?.data?.parts ?? [];
  const locations: Location[] = locationsData?.data?.locations ?? [];
  const employees: Employee[] = employeesData?.data?.employees ?? [];

  // Local state for dynamic data
  const [partSearchOpen, setPartSearchOpen] = useState<{ [key: number]: boolean }>({});
  const [assetSearchOpen, setAssetSearchOpen] = useState(false);
  const [recipientSearchOpen, setRecipientSearchOpen] = useState(false);
  const [ticketSearchOpen, setTicketSearchOpen] = useState(false);
  
  // State to track whether each item is a new part (for receipt) or existing part selection
  const [isNewPart, setIsNewPart] = useState<{ [key: number]: boolean }>({});
  
  // State for category management
  const [showNewCategoryInput, setShowNewCategoryInput] = useState<{ [key: number]: boolean }>({});
  const [newlyAddedCategories, setNewlyAddedCategories] = useState<string[]>([]);
  
  const [filteredTickets, setFilteredTickets] = useState<Ticket[]>([]);
  const [isLoadingTickets, setIsLoadingTickets] = useState(false);
  
  // Track if transaction-level fields have been auto-filled from first part (for issue transactions)
  const [isAutoFilledFromPart, setIsAutoFilledFromPart] = useState(false);
  
  // Form setup
  const form = useForm<FormData>({
    resolver: zodResolver(stockTransactionFormSchema),
    defaultValues: {
      transactionType: initialData?.transactionType || 'receipt',
      // Same seed as the state above, so the two never disagree: the state drives the UI and the
      // submitted payload, the form value drives the schema's SAP-only rules, and both start from
      // the record being edited. `setPartSource` updates both together.
      partSource: initialData?.partSource ?? 'fmms',
      transactionDate: initialData?.transactionDate ? new Date(initialData.transactionDate) : new Date(),
      description: initialData?.description || '',
      materialCode: initialData?.materialCode || '',
      purchaseOrderNumber: initialData?.purchaseOrderNumber || '',
      referenceNumber: initialData?.referenceNumber || '',
      vendorName: initialData?.vendorName || '',
      vendorContact: initialData?.vendorContact || '',
      sourceLocation: initialData?.sourceLocation || '',
      destinationLocation: initialData?.destinationLocation || '',
      // Two-party transfers: non-super-admins may only transfer OUT of their own department
      sourceDepartment: initialData?.sourceDepartment || (user?.accessLevel !== 'super_admin' ? user?.department || '' : ''),
      destinationDepartment: initialData?.destinationDepartment || '',
      supplier: initialData?.supplier || '',
      recipient: initialData?.recipient || '',
      recipientType: initialData?.recipientType || 'other',
      assetId: initialData?.assetId || '',
      assetName: initialData?.assetName || '',
      workOrderId: initialData?.workOrderId || '',
      workOrderNumber: initialData?.workOrderNumber || '',
      items: initialData?.items?.map(item => ({
        ...item,
        // Add new fields with defaults for existing data
        category: (item as any).category || '',
        department: (item as any).department || user?.department || '',
        supplier: (item as any).supplier || '',
        description: (item as any).description || '',
        sku: (item as any).sku || '',
        materialCode: (item as any).materialCode || '',
      })) || [],
      priority: initialData?.priority || 'normal',
      notes: initialData?.notes || '',
      internalNotes: initialData?.internalNotes || '',
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });

  const watchedTransactionType = form.watch("transactionType");
  const watchedSourceDepartment = form.watch("sourceDepartment");
  const watchedRecipientType = form.watch("recipientType");
  const watchedItems = form.watch("items");
  const watchedAssetId = form.watch("assetId");

  // Derived, not stored. Filtering used to be a useState written from a useEffect; deriving it here
  // is what makes the stores' nested-set() filter bug structurally impossible.
  const isSuperAdmin = user?.accessLevel === 'super_admin';

  // Parts are filtered by department strictly — inventory control.
  const fmmsParts = useMemo(
    () =>
      isSuperAdmin
        ? parts
        : parts.filter(
            part =>
              part.department === user?.department ||
              part.departmentsServed?.includes(user?.department || '')
          ),
    [parts, isSuperAdmin, user?.department]
  );

  /**
   * SAP-sourced rows, shaped like a Part so the existing picker renders them unchanged.
   *
   * `id` carries the SAP ROW KEY, not an FMMS part id — that is what lands in `items.partId` and it
   * is deliberate: a SAP transaction never goes near applyInventoryForTransaction, and if one ever
   * did, `Part.findById(rowKey)` throws rather than touching the wrong part.
   */
  const sapRows: SapStockRowView[] = sapStock?.rows ?? [];
  const sapAsParts = useMemo(
    () =>
      sapRows.map((row) => ({
        id: row.rowKey,
        partNumber: row.material,
        name: row.description || row.material,
        category: `${row.plant} / ${row.storageLocation} · ${row.quantity} ${row.baseUnit}`,
        unitPrice: row.movingPrice ? Number(row.movingPrice) : 0,
        quantity: row.quantityValue,
        department: row.department || user?.department || '',
        __sap: row,
      })) as unknown as Part[],
    [sapRows, user?.department]
  );

  const filteredParts = partSource === 'sap' ? sapAsParts : fmmsParts;

  // Assets are NOT filtered: a user may issue parts against another department's asset, because
  // maintenance and repairs cross departments.
  const filteredAssets = assets;

  // Employees are filtered by department for recipient selection.
  const filteredEmployees = useMemo(
    () =>
      isSuperAdmin
        ? employees
        : employees.filter(employee => employee.department === user?.department),
    [employees, isSuperAdmin, user?.department]
  );

  // Validate stock availability when transaction type or items change
  useEffect(() => {
    if (watchedItems) {
      watchedItems.forEach((item, index) => {
        if (item.partId) {
          validateStockAvailability(index);
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedTransactionType, watchedItems]);

  // Reset auto-fill flag when transaction type changes
  useEffect(() => {
    // Clear the auto-fill flag when transaction type changes to allow re-filling with new transaction type logic
    setIsAutoFilledFromPart(false);
    console.log('[AUTO-FILL] Transaction type changed to:', watchedTransactionType, '- Reset auto-fill flag');
  }, [watchedTransactionType]);

  // Fetch tickets dynamically based on asset selection and department
  useEffect(() => {
    const fetchTicketsForForm = async () => {
      if (!user) return;

      setIsLoadingTickets(true);
      try {
        const filters: any = {
          limit: 100, // Get more tickets for selection
          sortBy: 'loggedDateTime',
          sortOrder: 'desc',
        };

        // If asset is selected, filter by that asset
        if (watchedAssetId) {
          console.log('[TICKETS] Fetching tickets for asset:', watchedAssetId);
          filters.equipmentId = watchedAssetId;
        } else {
          // Otherwise, filter by user's department
          console.log('[TICKETS] Fetching tickets for department:', user.department);
          filters.department = user.department;
        }

        const response = await ticketsApi.getTickets(filters);
        
        if (response.success && response.data) {
          const tickets = (response.data as any).tickets || [];
          setFilteredTickets(tickets);
          console.log('[TICKETS] Fetched tickets:', tickets.length, 'tickets');
        } else {
          console.error('[TICKETS] Failed to fetch tickets:', response.error);
          setFilteredTickets([]);
        }
      } catch (error) {
        console.error('[TICKETS] Error fetching tickets:', error);
        setFilteredTickets([]);
      } finally {
        setIsLoadingTickets(false);
      }
    };

    fetchTicketsForForm();
  }, [watchedAssetId, user]);

  // Add new item
  const addItem = () => {
    append({
      partId: '',
      partNumber: '',
      partName: '',
      quantity: 1,
      unitCost: 0,
      totalCost: 0,
      fromLocation: '',
      toLocation: '',
      notes: '',
      // Fields for new part creation (receipt transactions)
      category: '',
      department: user?.department || '',
      supplier: '',
      description: '',
      sku: '',
      materialCode: '',
    });
  };

  // Remove item
  const removeItem = (index: number) => {
    remove(index);
    // Clean up the isNewPart state
    setIsNewPart(prev => {
      const newState = { ...prev };
      delete newState[index];
      // Reindex the remaining items
      const reindexed: { [key: number]: boolean } = {};
      Object.entries(newState).forEach(([key, value]) => {
        const keyNum = parseInt(key);
        if (keyNum > index) {
          reindexed[keyNum - 1] = value;
        } else {
          reindexed[keyNum] = value;
        }
      });
      return reindexed;
    });
  };

  // Toggle between new part creation and existing part selection for receipt transactions
  const togglePartMode = (index: number) => {
    setIsNewPart(prev => ({ ...prev, [index]: !prev[index] }));
    
    // Clear part-related fields when switching modes
    form.setValue(`items.${index}.partId`, '');
    form.setValue(`items.${index}.partNumber`, '');
    form.setValue(`items.${index}.partName`, '');
    form.setValue(`items.${index}.category`, '');
    form.setValue(`items.${index}.description`, '');
    form.setValue(`items.${index}.sku`, '');
    form.setValue(`items.${index}.materialCode`, '');
  };

  // Handle adding new category
  const handleAddNewCategory = (index: number, categoryName: string) => {
    if (categoryName.trim() && !existingCategories.includes(categoryName.trim())) {
      setNewlyAddedCategories(prev => [...prev, categoryName.trim()]);
      form.setValue(`items.${index}.category`, categoryName.trim());
      setShowNewCategoryInput(prev => ({ ...prev, [index]: false }));
    }
  };

  // Calculate existing categories from parts
  const existingCategories = [...new Set([
    ...filteredParts.map(part => part.category).filter(Boolean), 
    ...newlyAddedCategories
  ])];

  // Toggle new category input
  const toggleNewCategoryInput = (index: number) => {
    setShowNewCategoryInput(prev => ({ ...prev, [index]: !prev[index] }));
  };

  // Handle part selection
  const handlePartSelect = (index: number, part: Part) => {
    // Close FIRST. This used to sit at the end of the function, so the SAP branch's early return
    // skipped it and the dropdown stayed open after picking a SAP material. At the top it cannot be
    // skipped by any future early return either.
    setPartSearchOpen(prev => ({ ...prev, [index]: false }));

    form.setValue(`items.${index}.partId`, part.id);
    form.setValue(`items.${index}.partNumber`, part.partNumber);
    form.setValue(`items.${index}.partName`, part.name);
    // The part's material code was never carried onto the item, even though the item schema
    // declares it and the parts list returns it. Without it nothing downstream can tell whether the
    // chosen part is mirrored in SAP — which is what the OI-06 notice keys on.
    if (part.materialCode) form.setValue(`items.${index}.materialCode`, part.materialCode);
    form.setValue(`items.${index}.unitCost`, part.unitPrice || 0);

    const quantityNow = form.getValues(`items.${index}.quantity`) || 1;
    form.setValue(`items.${index}.totalCost`, quantityNow * (part.unitPrice || 0));

    // SAP-sourced row: snapshot the SAP facts NOW. The mirror is swept on every sync, so a row can
    // disappear between picking it and approving the transaction — the posting must not depend on
    // it still being there. Units are echoed verbatim; nothing here converts a UoM.
    const sapRow = (part as unknown as { __sap?: SapStockRowView }).__sap;
    if (sapRow) {
      form.setValue(`items.${index}.sapMaterial`, sapRow.material);
      form.setValue(`items.${index}.sapPlant`, sapRow.plant);
      form.setValue(`items.${index}.sapStorageLocation`, sapRow.storageLocation);
      form.setValue(`items.${index}.sapBaseUnit`, sapRow.baseUnit);
      // Defaults to the base unit; the user overrides it for a PO ordered in a different unit.
      if (!form.getValues(`items.${index}.sapOrderUnit`)) {
        form.setValue(`items.${index}.sapOrderUnit`, sapRow.baseUnit);
      }
      // SAP owns this stock, so there is no FMMS quantity to validate against.
      return;
    }

    // Validate stock availability after part selection
    validateStockAvailability(index, quantityNow);
    const quantity = quantityNow;

    // AUTO-FILL LOGIC FOR ISSUE TRANSACTIONS
    // When first part is selected in an issue transaction, auto-fill procurement fields from part data
    if (watchedTransactionType === 'issue' && !isAutoFilledFromPart) {
      console.log('[AUTO-FILL] Issue transaction detected - auto-filling from part:', part.partNumber);
      
      // Auto-fill Material Code
      if (part.materialCode) {
        form.setValue('materialCode', part.materialCode);
        console.log('[AUTO-FILL] Material Code:', part.materialCode);
      }
      
      // Auto-fill Purchase Order Number
      if (part.purchaseOrderNumber) {
        form.setValue('purchaseOrderNumber', part.purchaseOrderNumber);
        console.log('[AUTO-FILL] Purchase Order Number:', part.purchaseOrderNumber);
      }
      
      // Auto-fill Vendor Name
      if (part.vendorName) {
        form.setValue('vendorName', part.vendorName);
        console.log('[AUTO-FILL] Vendor Name:', part.vendorName);
      }
      
      // Auto-fill Vendor Contact
      if (part.vendorContact) {
        form.setValue('vendorContact', part.vendorContact);
        console.log('[AUTO-FILL] Vendor Contact:', part.vendorContact);
      }
      
      // Auto-fill Supplier (from part's supplier field)
      if (part.supplier) {
        form.setValue('supplier', part.supplier);
        console.log('[AUTO-FILL] Supplier:', part.supplier);
      }
      
      // Mark as auto-filled to prevent re-filling when more items added
      setIsAutoFilledFromPart(true);
      
      console.log('[AUTO-FILL] Transaction-level fields auto-filled successfully from part');
    }
  };

  // Handle asset selection
  const handleAssetSelect = (asset: Asset) => {
    form.setValue('assetId', asset.id);
    form.setValue('assetName', asset.name);
    setAssetSearchOpen(false);
  };

  // Handle recipient selection
  const handleRecipientSelect = (recipient: Employee) => {
    form.setValue('recipient', recipient.name);
    form.setValue('recipientType', 'employee');
    setRecipientSearchOpen(false);
  };

  // Handle ticket selection
  const handleTicketSelect = (ticket: Ticket) => {
    form.setValue('workOrderId', ticket.id);
    form.setValue('workOrderNumber', ticket.ticketId);
    setTicketSearchOpen(false);
    console.log('[TICKET SELECT] Selected ticket:', ticket.ticketId, '-', ticket.subject);
  };

  // Enhanced stock validation function
  const validateStockAvailability = (index: number, quantity?: number) => {
    const partId = form.getValues(`items.${index}.partId`);
    const itemQuantity = quantity !== undefined ? quantity : form.getValues(`items.${index}.quantity`) || 0;

    // SAP-sourced items hold their stock in SAP, not in the FMMS `parts` list. The lookup below can
    // never match one, so it would stamp a false "Part not found" on the quantity field the instant
    // a SAP part is picked. Guarded HERE rather than at each caller: this runs from a useEffect on
    // every item change, from handlePartSelect and from handleQuantityChange.
    if (partSource === 'sap') {
      form.clearErrors(`items.${index}.quantity`);
      return;
    }

    // Only validate for outbound transactions (issue, scrap)
    // Note: 'transfer' is handled separately as it affects both source and destination
    if (!partId || !['issue', 'scrap'].includes(watchedTransactionType)) {
      form.clearErrors(`items.${index}.quantity`);
      return;
    }

    const part = parts.find(p => p.id === partId);
    if (!part) {
      form.setError(`items.${index}.quantity`, {
        type: 'manual',
        message: 'Part not found. Please select a valid part.',
      });
      return;
    }

    // Check current stock levels
    const availableStock = part.quantity || 0;
    if (availableStock < itemQuantity) {
      form.setError(`items.${index}.quantity`, {
        type: 'manual',
        message: `Insufficient stock. Available: ${availableStock}, Requested: ${itemQuantity}`,
      });
    } else if (availableStock === 0) {
      form.setError(`items.${index}.quantity`, {
        type: 'manual',
        message: 'Part is out of stock.',
      });
    } else if (availableStock <= (part.minStockLevel || 0) && availableStock - itemQuantity < (part.minStockLevel || 0)) {
      // Warning for low stock after transaction (but allow it)
      console.warn(`Transaction will result in low stock for ${part.partNumber}`);
      form.clearErrors(`items.${index}.quantity`);
    } else {
      form.clearErrors(`items.${index}.quantity`);
    }
  };

  // Update total cost when quantity changes
  const handleQuantityChange = (index: number, quantity: number) => {
    form.setValue(`items.${index}.quantity`, quantity);
    
    const unitCost = form.getValues(`items.${index}.unitCost`) || 0;
    form.setValue(`items.${index}.totalCost`, quantity * unitCost);
    
    // Validate stock availability for outbound transactions
    validateStockAvailability(index, quantity);
  };

  // Update total cost when unit cost changes
  const handleUnitCostChange = (index: number, unitCost: number) => {
    const quantity = form.getValues(`items.${index}.quantity`) || 1;
    form.setValue(`items.${index}.totalCost`, quantity * unitCost);
  };

  // Comprehensive client-side validation
  const validateSubmission = (data: FormData): string[] => {
    const errors: string[] = [];
    let hasFieldErrors = false;

    // Validate stock availability for outbound transactions (issue, scrap)
    // Transfer validation is handled separately in the backend
    if (['issue', 'scrap'].includes(data.transactionType)) {
      data.items.forEach((item, index) => {
        const part = filteredParts.find(p => p.id === item.partId);
        if (part && part.quantity < item.quantity) {
          const msg = `Insufficient stock for ${item.partName}. Available: ${part.quantity}, Requested: ${item.quantity}`;
          errors.push(`Item ${index + 1}: ` + msg);
          form.setError(`items.${index}.quantity`, { type: 'manual', message: msg });
          hasFieldErrors = true;
        }
      });
    }

    // Validate required fields based on transaction type
    if (data.transactionType === 'receipt' && !data.supplier) {
      errors.push('Supplier is required for receipt transactions');
    }

    if (data.transactionType === 'issue' && !data.recipient && !data.destinationLocation) {
      errors.push('Recipient or destination location is required for issue transactions');
    }

    if (data.transactionType === 'transfer' &&
        (!data.sourceDepartment || !data.destinationDepartment)) {
      errors.push('Both source and destination departments are required for transfer transactions');
    }

    if (data.transactionType === 'transfer' &&
        data.sourceDepartment && data.sourceDepartment === data.destinationDepartment) {
      errors.push('Source and destination departments must be different for transfers');
    }

    if (data.transactionType === 'transfer' &&
        (!data.sourceLocation || !data.destinationLocation)) {
      errors.push('Both source and destination locations are required for transfer transactions');
    }

    if (data.transactionType === 'transfer' && 
        data.sourceLocation === data.destinationLocation) {
      errors.push('Source and destination locations must be different for transfers');
    }

    // Validate item-specific requirements
    data.items.forEach((item, index) => {
      if (item.quantity <= 0) {
        errors.push(`Item ${index + 1}: Quantity must be greater than 0`);
      }
      if (item.unitCost && item.unitCost < 0) {
        errors.push(`Item ${index + 1}: Unit cost cannot be negative`);
      }
      
      // For receipt transactions, validate based on mode
      if (data.transactionType === 'receipt') {
        const hasExistingPart = item.partId && item.partId.trim().length > 0;
        const hasNewPartInfo = item.category && item.sku && item.description;
        
        if (!hasExistingPart && !hasNewPartInfo) {
          errors.push(`Item ${index + 1}: Must either select an existing part or provide complete new part information (category, SKU, description)`);
        }
      } else {
        // For non-receipt transactions, must have existing part
        if (!item.partId || item.partId.trim().length === 0) {
          errors.push(`Item ${index + 1}: Must select an existing part from inventory`);
          form.setError(`items.${index}.partId`, { type: 'manual', message: 'Please select a part.' });
          hasFieldErrors = true;
        }
        
        // Validate stock availability for outbound transactions (issue, scrap).
        //
        // FMMS-sourced items only. A SAP item's `partId` is the SAP mirror ROW KEY, not an FMMS part
        // id, so `parts.find` never matches one and every SAP goods issue was rejected with
        // "Part not found in inventory". There is nothing to check locally either: SAP holds that
        // stock, and SAP itself rejects an over-issue at posting time.
        if (['issue', 'scrap'].includes(data.transactionType) && partSource !== 'sap') {
        const part = parts.find(p => p.id === item.partId);
        if (part) {
          const availableStock = part.quantity || 0;
          if (availableStock < item.quantity) {
            const msg = `Insufficient stock (Available: ${availableStock}, Requested: ${item.quantity})`;
            errors.push(`${item.partName}: ` + msg);
            form.setError(`items.${index}.quantity`, { type: 'manual', message: msg });
            hasFieldErrors = true;
          } else if (availableStock === 0) {
            errors.push(`${item.partName}: Part is out of stock`);
            form.setError(`items.${index}.quantity`, { type: 'manual', message: 'Out of stock' });
            hasFieldErrors = true;
          }
        } else if (item.partId) {
          errors.push(`${item.partName}: Part not found in inventory`);
          form.setError(`items.${index}.partId`, { type: 'manual', message: 'Part not found' });
          hasFieldErrors = true;
        }
        }
      }
    });

    // Validate total items limit
    if (data.items.length > 50) {
      errors.push('Cannot exceed 50 items per transaction');
    }

    return errors;
  };

  // Form submission
  const handleSubmit = async (data: FormData) => {
    try {
      // Run comprehensive validation
      const validationErrors = validateSubmission(data);
      
      if (validationErrors.length > 0) {
        // Display validation errors to the user
        console.error('Form Validation Failed:', validationErrors);
        
        toast.error(validationErrors[0] || 'Please fix the highlighted validation errors before submitting.');
        
        return;
      }

      const formattedData: StockTransactionFormData = {
        ...data,
        // The source is UI state, not a form field, so it is stamped on here. The server validates
        // it again and refuses a mixed transaction — this is convenience, not the guard.
        partSource,
        transactionDate: format(data.transactionDate, 'yyyy-MM-dd'),
        // Department fields are transfer-only; strip values left behind by a type change
        // (a stale destinationDepartment would surface this doc in another department's list)
        ...(data.transactionType !== 'transfer'
          ? { sourceDepartment: undefined, destinationDepartment: undefined }
          : {}),
        items: data.items.map(item => ({
          ...item,
          totalCost: item.quantity * (item.unitCost || 0),
          // Ensure partId is either a valid string or omitted for new parts
          ...(item.partId ? { partId: item.partId } : {}),
        })),
      };

      await onSubmit(formattedData);
    } catch (error) {
      console.error('Error submitting form:', error);
    }
  };

  // Calculate total amount
  const totalAmount = form.watch("items")?.reduce((sum, item) => 
    sum + (item.totalCost || (item.quantity * (item.unitCost || 0))), 0
  ) || 0;

  // Get transaction type specific labels
  const getTransactionTypeLabels = (type: string) => {
    switch (type) {
      case 'receipt':
        return {
          sourceLabel: 'Supplier Address',
          destinationLabel: 'Receiving Location',
          showSupplier: true,
          showRecipient: false,
        };
      case 'issue':
        return {
          sourceLabel: 'From Location',
          destinationLabel: 'To Location/Recipient',
          showSupplier: false,
          showRecipient: true,
        };
      case 'transfer':
        return {
          sourceLabel: 'From Location (Source Department)',
          destinationLabel: 'To Location (Destination Department)',
          showSupplier: false,
          showRecipient: false,
        };
      case 'adjustment':
        return {
          sourceLabel: 'Location',
          destinationLabel: 'Adjusted Location',
          showSupplier: false,
          showRecipient: false,
        };
      case 'scrap':
        return {
          sourceLabel: 'From Location',
          destinationLabel: 'Disposal Location',
          showSupplier: false,
          showRecipient: false,
        };
      default:
        return {
          sourceLabel: 'Source Location',
          destinationLabel: 'Destination Location',
          showSupplier: false,
          showRecipient: false,
        };
    }
  };

  const typeLabels = getTransactionTypeLabels(watchedTransactionType);

  return {
    form,
    handleSubmit,
    fields,
    addItem,
    removeItem,
    watchedTransactionType,
    watchedSourceDepartment,
    watchedRecipientType,
    watchedAssetId,
    isAutoFilledFromPart,
    isNewPart,
    togglePartMode,
    existingCategories,
    toggleNewCategoryInput,
    showNewCategoryInput,
    handleAddNewCategory,
    partSearchOpen,
    setPartSearchOpen,
    filteredParts,
    handlePartSelect,
    partSource,
    partSearch,
    setPartSearch,
    /**
     * Switching source CLEARS the items. A transaction is one source or the other — an FMMS part
     * left behind in a SAP transaction has no material to post, and a SAP row left in an FMMS one
     * has no local part to decrement. The server rejects both, but silently carrying stale rows
     * across the switch would turn that into a confusing save-time error instead of an obvious
     * empty list.
     */
    setPartSource: (next: 'fmms' | 'sap') => {
      if (next === partSource) return;
      setPartSource(next);
      /*
       * Mirror it into the FORM as well, not just component state.
       *
       * The schema has two rules keyed on `data.partSource` — the purchase-order rule and the
       * vendor-reference rule — and until this line existed neither could ever fire: `partSource`
       * was React state that was only merged into the payload at submit, so at validation time
       * `data.partSource` was always `undefined`. The rules read as enforced and were not.
       */
      form.setValue('partSource', next);
      form.setValue('items', [{ partId: '', partNumber: '', partName: '', quantity: 1, unitCost: 0, totalCost: 0 }] as any);
      setIsNewPart({});
      setPartSearchOpen({});
    },
    // The toggle is only offered when the server says the module is on, so a deployment with SAP
    // disabled shows exactly the form it shows today.
    sapAvailable: sapEnabled === true,
    handleQuantityChange,
    handleUnitCostChange,
    totalAmount,
    typeLabels,
    recipientSearchOpen,
    setRecipientSearchOpen,
    filteredEmployees,
    handleRecipientSelect,
    user,
    isLoadingDepartments,
    departmentsData,
    locations,
    assetSearchOpen,
    setAssetSearchOpen,
    filteredAssets,
    handleAssetSelect,
    isLoadingTickets,
    ticketSearchOpen,
    setTicketSearchOpen,
    filteredTickets,
    handleTicketSelect,
  };
}
