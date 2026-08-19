"use client";

import React, { useState, useEffect, useMemo } from "react";
import { format } from "date-fns";
import {
  Search,
  Filter,
  Eye,
  Edit,
  Trash2,
  Plus,
  CheckCircle,
  XCircle,
  Clock,
  AlertTriangle,
  Package,
  ArrowUpDown,
  MoreHorizontal,
  Download,
  FileText,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FilterBar } from "@/components/common/filter-bar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";

import type { StockTransaction } from "@/types/stock-transaction";
import { useAuthStore } from "@/stores/auth-store";
import { useStockTransactionsStore } from "@/stores/stock-transactions-store";
import { useStockTransactions } from "@/hooks/use-stock-transactions";
import { filterTransactions } from "@/lib/domain/stock/filter-transactions";
import { StockTransactionInventoryReport } from "@/components/stock-transactions/stock-transaction-inventory-report";
import { cn } from "@/lib/utils";
import { useDepartments } from "@/hooks/use-departments";
import { TablePagination } from "@/components/common/table-pagination";

interface StockTransactionListProps {
  onCreateNew: () => void;
  onView: (transaction: StockTransaction) => void;
  onEdit: (transaction: StockTransaction) => void;
  onDelete: (transaction: StockTransaction) => void;
  onStatusUpdate: (transaction: StockTransaction) => void;
  /**
   * The tab strip, rendered by this component BETWEEN the filter bar and the table.
   *
   * The page owns the `Tabs` state, but the agreed reading order is filter → tabs → table, and the
   * strip is a child of `Tabs` — so the page hands it down rather than rendering it above, which is
   * where it used to sit (above the filter, and above the action buttons).
   */
  tabStrip?: React.ReactNode;
  /** Report dialog state is lifted so the trigger can live in the page header beside the title. */
  isReportOpen?: boolean;
  onReportOpenChange?: (open: boolean) => void;
  /** Lets the page disable its "Generate Report" button when the filtered set is empty. */
  onFilteredCountChange?: (count: number) => void;
}

export function StockTransactionList({
  onCreateNew,
  onView,
  onEdit,
  onDelete,
  onStatusUpdate,
  tabStrip,
  isReportOpen: isReportOpenProp,
  onReportOpenChange,
  onFilteredCountChange,
}: StockTransactionListProps) {
  const { user } = useAuthStore();
  const { filters, searchTerm, setFilters, setSearchTerm } = useStockTransactionsStore();

  // The department filter used to hardcode 5 names, so any department TYJ created was unreachable
  // from it — while the form in this same module already read them from the API.
  const { data: departmentsData, isLoading: departmentsLoading, error: departmentsError } = useDepartments();
  const departments = departmentsData?.data?.departments || [];

  // The server query is keyed on `filters`; the search below is a client-side narrowing of the page
  // the server returned. Two different things — deriving it makes that explicit.
  const { transactions, isLoading, pagination } = useStockTransactions(filters);

  const filteredTransactions = useMemo(
    () => filterTransactions(transactions, searchTerm),
    [transactions, searchTerm]
  );

  useEffect(() => {
    onFilteredCountChange?.(filteredTransactions.length);
  }, [filteredTransactions.length, onFilteredCountChange]);

  const [sortBy, setSortBy] = useState<string>('transactionDate');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [isReportOpenLocal, setIsReportOpenLocal] = useState(false);
  const isReportOpen = isReportOpenProp ?? isReportOpenLocal;
  const setIsReportOpen = onReportOpenChange ?? setIsReportOpenLocal;

  // Debug: Log user data when component mounts or user changes
  useEffect(() => {
    console.log('👤 [StockTransactionList] User data from auth store:', {
      email: user?.email,
      name: user?.name,
      role: user?.role,
      accessLevel: user?.accessLevel,
      department: user?.department,
      fullUser: user
    });
  }, [user]);

  // Load transactions on component mount
  // Filter transactions when search term changes
  // Handle search
  const handleSearch = (value: string) => {
    setSearchTerm(value);
  };

  // Handle filter changes
  const handleFilterChange = (key: string, value: string) => {
    setFilters({ ...filters, [key]: value === 'all' ? undefined : value });
  };

  // Handle sorting
  const handleSort = (field: string) => {
    const newSortOrder = sortBy === field && sortOrder === 'asc' ? 'desc' : 'asc';
    setSortBy(field);
    setSortOrder(newSortOrder);
    
    setFilters({ ...filters, sortBy: field, sortOrder: newSortOrder as 'asc' | 'desc' });
  };

  // Handle pagination
  const handlePageChange = (page: number) => {
    setFilters({ ...filters, page });
  };

  // Get status badge variant with enhanced colors
  const getStatusBadgeVariant = (status: string) => {
    switch (status.toLowerCase()) {
      case 'completed':
        return 'default';
      case 'approved':
        return 'secondary';
      case 'pending':
        return 'outline';
      case 'draft':
        return 'outline';
      case 'cancelled':
        return 'destructive';
      case 'in-progress':
        return 'outline';
      case 'rejected':
        return 'destructive';
      default:
        return 'outline';
    }
  };

  // Get custom status styling
  const getStatusStyling = (status: string) => {
    switch (status.toLowerCase()) {
      case 'completed':
        return 'bg-green-100 text-green-800 border-green-200 hover:bg-green-200';
      case 'approved':
        return 'bg-blue-100 text-blue-800 border-blue-200 hover:bg-blue-200';
      case 'pending':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200 hover:bg-yellow-200';
      case 'draft':
        return 'bg-gray-100 text-foreground border-border hover:bg-gray-200';
      case 'cancelled':
        return 'bg-red-100 text-red-800 border-red-200 hover:bg-red-200';
      case 'in-progress':
        return 'bg-orange-100 text-orange-800 border-orange-200 hover:bg-orange-200';
      case 'rejected':
        return 'bg-red-100 text-red-800 border-red-200 hover:bg-red-200';
      default:
        return 'bg-gray-100 text-foreground border-border hover:bg-gray-200';
    }
  };

  // Get status icon with enhanced colors
  const getStatusIcon = (status: string) => {
    switch (status.toLowerCase()) {
      case 'completed':
        return <CheckCircle className="h-4 w-4 text-green-600" />;
      case 'approved':
        return <CheckCircle className="h-4 w-4 text-teal-600" />;
      case 'pending':
        return <Clock className="h-4 w-4 text-yellow-600" />;
      case 'draft':
        return <Edit className="h-4 w-4 text-muted-foreground" />;
      case 'cancelled':
        return <XCircle className="h-4 w-4 text-red-600" />;
      case 'in-progress':
        return <Clock className="h-4 w-4 text-orange-600" />;
      case 'rejected':
        return <XCircle className="h-4 w-4 text-red-600" />;
      default:
        return <Clock className="h-4 w-4 text-muted-foreground" />;
    }
  };

  // Get priority badge variant
  const getPriorityBadgeVariant = (priority: string) => {
    switch (priority) {
      case 'urgent':
        return 'destructive';
      case 'high':
        return 'destructive';
      case 'normal':
        return 'secondary';
      case 'low':
        return 'outline';
      default:
        return 'secondary';
    }
  };

  // Get transaction type icon
  const getTransactionTypeIcon = (type: string) => {
    switch (type) {
      case 'receipt':
        return <Plus className="h-4 w-4 text-green-600" />;
      case 'issue':
        return <Package className="h-4 w-4 text-teal-600" />;
      case 'transfer':
        return <ArrowUpDown className="h-4 w-4 text-purple-600" />;
      case 'adjustment':
        return <Edit className="h-4 w-4 text-yellow-600" />;
      case 'scrap':
        return <Trash2 className="h-4 w-4 text-red-600" />;
      default:
        return <Package className="h-4 w-4" />;
    }
  };

  // Check if user can perform actions
  const canEdit = (transaction: StockTransaction) => {
    // Only super_admin and department_admin (department lead) can edit
    if (user?.accessLevel === 'super_admin') {
      return true;
    }
    
    if (user?.accessLevel === 'department_admin') {
      // Department admins can only edit transactions from their department
      return transaction.department === user?.department;
    }
    
    return false;
  };

  const canDelete = (transaction: StockTransaction) => {
    // Debug logging
    console.log('🗑️ [canDelete] Checking delete permission:', {
      userEmail: user?.email,
      userAccessLevel: user?.accessLevel,
      transactionStatus: transaction.status,
      transactionId: transaction.id
    });

    // Only super_admin can delete transactions
    if (user?.accessLevel === 'super_admin') {
      // Super admin can delete any transaction (with appropriate warnings)
      // Note: Backend API will still enforce draft/pending restriction for safety
      const canDeleteStatus = true; // Allow UI to show delete option for all statuses
      console.log('🗑️ [canDelete] Super admin check:', {
        canDeleteStatus,
        status: transaction.status,
        note: 'Super admin can attempt to delete any status (backend may restrict)'
      });
      return canDeleteStatus;
    }
    
    console.log('🗑️ [canDelete] Not super admin, cannot delete');
    return false;
  };

  const canApprove = (transaction: StockTransaction) => {
    // Only super admin and department admin can update status
    if (user?.accessLevel === 'super_admin') {
      return true;
    }
    
    if (user?.accessLevel === 'department_admin') {
      // Two-party transfers: source admin may send/cancel, destination admin approves —
      // the status route enforces the exact per-transition rule
      if (transaction.transactionType === 'transfer') {
        return user?.department === transaction.sourceDepartment ||
               user?.department === transaction.destinationDepartment;
      }
      // Department admins can only update status for transactions from their department
      return transaction.department === user?.department;
    }

    return false;
  };

  // Loading skeleton
  if (isLoading && filteredTransactions.length === 0) {
    return (
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <Skeleton className="h-8 w-64" />
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* No action row here. "Generate Report" and "Create Transaction" moved into the page's
          PageHeader so they sit on the title's own line, right-aligned — they used to render below
          the tab strip, floating in the middle of the page with nothing to align to. */}

      {/* Filters and Search — shared FilterBar so the layout matches /employees */}
      <FilterBar
        search={searchTerm}
        onSearchChange={handleSearch}
        searchPlaceholder="Search transactions..."
        activeCount={[
          searchTerm !== "",
          !!filters.transactionType && filters.transactionType !== 'all',
          !!filters.status && filters.status !== 'all',
          !!filters.department && filters.department !== 'all',
        ].filter(Boolean).length}
        onClear={() => {
          // ONE setFilters call, not three. `handleFilterChange` spreads `filters` as captured at
          // this render, so calling it three times in a tick made each call overwrite the previous
          // one's result with the same stale snapshot — Type and Status came straight back and only
          // Department actually cleared. TYJ reported this as "Clear does not work".
          // Page resets too: clearing filters while on page 3 otherwise lands on a page that no
          // longer exists in the unfiltered set.
          setSearchTerm("")
          setFilters({
            ...filters,
            transactionType: undefined,
            status: undefined,
            department: undefined,
            page: 1,
          })
        }}
      >
        <div className="space-y-2">
          <Label className="text-sm font-medium">Transaction Type</Label>
          <Select
            value={filters.transactionType || 'all'}
            onValueChange={(value) => handleFilterChange('transactionType', value)}
          >
            <SelectTrigger><SelectValue placeholder="Transaction Type" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="receipt">Receipt</SelectItem>
              <SelectItem value="issue">Issue</SelectItem>
              <SelectItem value="transfer">Transfer</SelectItem>
              <SelectItem value="adjustment">Adjustment</SelectItem>
              <SelectItem value="scrap">Scrap</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label className="text-sm font-medium">Status</Label>
          <Select
            value={filters.status || 'all'}
            onValueChange={(value) => handleFilterChange('status', value)}
          >
            <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {user?.accessLevel === 'super_admin' && (
          <div className="space-y-2">
            <Label className="text-sm font-medium">Department</Label>
            <Select
              value={filters.department || 'all'}
              onValueChange={(value) => handleFilterChange('department', value)}
            >
              <SelectTrigger><SelectValue placeholder="Department" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Departments</SelectItem>
                {departmentsLoading ? (
                  <SelectItem value="loading" disabled>Loading departments...</SelectItem>
                ) : departmentsError ? (
                  <SelectItem value="error" disabled>Error loading departments</SelectItem>
                ) : departments.length === 0 ? (
                  <SelectItem value="none" disabled>No departments found</SelectItem>
                ) : (
                  departments.map((dept) => (
                    <SelectItem key={dept.id} value={dept.name}>{dept.name}</SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
        )}
      </FilterBar>

      {/* The tab strip sits HERE — under the filter, directly above the table it switches. */}
      {tabStrip}

      {/* Transactions Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[150px]">
                    <Button
                      variant="ghost"
                      onClick={() => handleSort('transactionNumber')}
                      className="h-auto p-0 font-semibold"
                    >
                      Transaction #
                      <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                  </TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>
                    <Button
                      variant="ghost"
                      onClick={() => handleSort('transactionDate')}
                      className="h-auto p-0 font-semibold"
                    >
                      Date
                      <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                  </TableHead>
                  <TableHead>Material Code</TableHead>
                  <TableHead>PO Number</TableHead>
                  <TableHead>Vendor Name</TableHead>
                  {/* <TableHead>Vendor Contact</TableHead> */}
                  <TableHead>Items</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Created By</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTransactions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={11} className="text-center py-8">
                      <div className="flex flex-col items-center gap-2">
                        <Package className="h-8 w-8 text-muted-foreground" />
                        <p className="text-muted-foreground">
                          {searchTerm ? 'No transactions found matching your search.' : 'No transactions found.'}
                        </p>
                        {!searchTerm && (
                          <Button onClick={onCreateNew} size="sm">
                            <Plus className="h-4 w-4 mr-2" />
                            Create First Transaction
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredTransactions.map((transaction) => (
                    // Clicking the row opens the transaction, matching /parts. The action menu KEEPS
                    // its "View Details" item: DESIGN.md §2.4 says never ship both, but /parts ships
                    // both today and TYJ's users are trained on the menu — removing it mid-demo is a
                    // regression for them and no gain for us. Deviation is deliberate; revisit after
                    // the demo window closes.
                    <TableRow
                      key={transaction.id}
                      className="hover:bg-muted/50 cursor-pointer"
                      onClick={() => onView(transaction)}
                    >
                      <TableCell className="font-medium">
                        {/* The keyboard path. A click handler on <tr> alone is unreachable by
                            keyboard and leaves activeElement on <body>, so closing the dialog drops
                            focus to the top of the page (sap-parts-table.tsx:117-130 documents it). */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onView(transaction)
                          }}
                          className="rounded underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          aria-label={`View details for transaction ${transaction.transactionNumber}`}
                        >
                          {transaction.transactionNumber}
                        </button>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {getTransactionTypeIcon(transaction.transactionType)}
                          <span className="capitalize">
                            {transaction.transactionType.replace('_', ' ')}
                          </span>
                        </div>
                        {transaction.transactionType === 'transfer' &&
                          transaction.sourceDepartment && transaction.destinationDepartment && (
                          <div className="text-xs text-muted-foreground mt-1">
                            {transaction.sourceDepartment} → {transaction.destinationDepartment}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {format(new Date(transaction.transactionDate), 'MMM dd, yyyy')}
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">
                          {transaction.materialCode || '-'}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">
                          {transaction.purchaseOrderNumber || '-'}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">
                          {transaction.vendorName || '-'}
                        </div>
                      </TableCell>
                      {/* <TableCell>
                        <div className="text-sm">
                          {transaction.vendorContact || '-'}
                        </div>
                      </TableCell> */}
                      <TableCell>
                        <div className="text-sm">
                          {transaction.totalItems || transaction.items.length} item{(transaction.totalItems || transaction.items.length) !== 1 ? 's' : ''}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Qty: {transaction.totalQuantity || transaction.items.reduce((sum, item) => sum + item.quantity, 0)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <div className="text-sm max-w-[200px] truncate cursor-help">
                                {transaction.description || '-'}
                              </div>
                            </TooltipTrigger>
                            {transaction.description && (
                              <TooltipContent side="top" className="max-w-[300px]">
                                <p className="text-sm">{transaction.description}</p>
                              </TooltipContent>
                            )}
                          </Tooltip>
                        </TooltipProvider>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={getStatusBadgeVariant(transaction.status)}
                          className={`flex items-center gap-1 w-fit border ${getStatusStyling(transaction.status)}`}
                        >
                          {getStatusIcon(transaction.status)}
                          <span className="capitalize font-medium">{transaction.status}</span>
                        </Badge>
                        {/* SAP posting state. `unknown` is the one an operator must act on, so it
                            is called out here rather than only on the detail page. */}
                        {(transaction as any).partSource === 'sap' && (
                          <Badge
                            variant="outline"
                            className={`mt-1 flex w-fit items-center gap-1 ${
                              (transaction as any).sapPostStatus === 'posted'
                                ? 'border-green-300 text-green-700 dark:text-green-300'
                                : (transaction as any).sapPostStatus === 'failed'
                                  ? 'border-red-300 text-red-700 dark:text-red-300'
                                  : 'border-amber-300 text-amber-800 dark:text-amber-200'
                            }`}
                          >
                            SAP{' '}
                            {{
                              posted: 'posted',
                              failed: 'failed',
                              unknown: 'unknown',
                              pending: 'pending',
                              skipped: 'not sent',
                            }[(transaction as any).sapPostStatus as string] ?? 'not sent'}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {transaction.totalAmount ? `S$${transaction.totalAmount.toFixed(2)}` : '-'}
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">{transaction.createdByName}</div>
                        <div className="text-xs text-muted-foreground">{transaction.department}</div>
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            {/* Every handler in this menu stops propagation: the row now has its
                                own onClick, so without this, opening the menu — or pressing
                                Delete — would ALSO open the detail dialog behind it.
                                ⚠️ stopPropagation ONLY — never preventDefault. Radix closes the menu
                                from its own click handler and skips it when the event is defaulted,
                                so preventDefault leaves the menu stuck open over the page with
                                `body { pointer-events: none }`. Measured, not theorised. */}
                            <Button variant="ghost" className="h-8 w-8 p-0" onClick={(e) => e.stopPropagation()}>
                              <span className="sr-only">Open menu</span>
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onView(transaction); }}>
                              <Eye className="mr-2 h-4 w-4" />
                              View Details
                            </DropdownMenuItem>
                            
                            {canEdit(transaction) && (
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onEdit(transaction); }}>
                                <Edit className="mr-2 h-4 w-4" />
                                Edit
                              </DropdownMenuItem>
                            )}
                            
                            {canApprove(transaction) && (
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onStatusUpdate(transaction); }}>
                                <CheckCircle className="mr-2 h-4 w-4" />
                                Update Status
                              </DropdownMenuItem>
                            )}
                            
                            {/* <DropdownMenuSeparator /> */}
                            {/* <DropdownMenuItem>
                              <Download className="mr-2 h-4 w-4" />
                              Export PDF
                            </DropdownMenuItem> */}
                            
                            {canDelete(transaction) && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem 
                                  onClick={(e) => { e.stopPropagation(); onDelete(transaction); }}
                                  className="text-destructive focus:text-destructive"
                                >
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  Delete Transaction
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Pagination — was one link per page, unbounded. Now a 5-page window. */}
      <TablePagination
        currentPage={pagination.currentPage}
        totalPages={pagination.totalPages}
        hasPrevious={pagination.hasPrevious}
        hasNext={pagination.hasNext}
        onPageChange={handlePageChange}
      />

      {/* Loading Overlay */}
      {isLoading && filteredTransactions.length > 0 && (
        <div className="fixed inset-0 bg-background/50 flex items-center justify-center z-50">
          <div className="flex items-center gap-2 bg-card dark:bg-slate-800 p-3 rounded-md">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            <span>Loading transactions...</span>
          </div>
        </div>
      )}

      {/* Stock Transaction Inventory Report */}
      {isReportOpen && (
        <StockTransactionInventoryReport 
          transactions={filteredTransactions}
          onClose={() => setIsReportOpen(false)}
        />
      )}
    </div>
  );
}
