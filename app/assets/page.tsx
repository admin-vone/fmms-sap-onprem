"use client"

import dynamic from 'next/dynamic'
import { useState, useEffect, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Plus, Search, FileText, Loader2, Upload } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { PageLayout, PageHeader, PageContent } from "@/components/page-layout"
import { FilterBar } from "@/components/common/filter-bar"
import { AssetListTable } from "@/components/asset-list-table"
import { AssetCreationForm } from "@/components/asset-creation-form"
// Lazy: opened on user action, so it must not sit in this route's first-load bundle.
const AssetEditForm = dynamic(() => import("@/components/asset-edit-form").then(m => m.AssetEditForm), { ssr: false })
import { ExcelImportDialog } from "@/components/assets/excel-import-dialog"
import { AssetsOverallReport } from "@/components/assets/assets-overall-report"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"

import { useAssets, useDeleteAsset, useInvalidateAssets, fetchAllAssets } from "@/hooks/use-assets-query"
import { useDebounce } from "@/hooks/use-debounce"
import { useAuthStore } from "@/stores/auth-store"
import type { Asset } from "@/types/asset"
import { fetchAllListPages } from "@/lib/fetch-all-pages"
import { useConfirm } from "@/components/common/confirm-dialog"

export default function AllAssetsPage() {
  const { confirm, dialog } = useConfirm()
  const [searchTerm, setSearchTerm] = useState("")
  // Same 300ms the old setTimeout-in-an-effect gave us.
  const debouncedSearchTerm = useDebounce(searchTerm, 300)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [selectedAssetForEdit, setSelectedAssetForEdit] = useState<Asset | null>(null)
  
  // Report state
  const [isReportOpen, setIsReportOpen] = useState(false)
  const [reportAssets, setReportAssets] = useState<Asset[]>([])
  const [isGeneratingReport, setIsGeneratingReport] = useState(false)


  // Helper function to get status colors for consistent styling
  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case "operational":
        return "bg-green-100 text-green-800 border-green-200"
      case "maintenance":
        return "bg-yellow-100 text-yellow-800 border-yellow-200"
      case "available":
        return "bg-blue-100 text-blue-800 border-blue-200"
      case "out-of-service":
        return "bg-red-100 text-red-800 border-red-200"
      case "in stock":
        return "bg-emerald-100 text-emerald-800 border-emerald-200"
      case "new":
        return "bg-purple-100 text-purple-800 border-purple-200"
      default:
        return "bg-gray-100 text-foreground border-border"
    }
  }
  
  
  // Use auth store for permissions
  const { user } = useAuthStore()
  
  // Check permissions - only super admin and department admin can create/edit assets
  const canModifyAssets = user?.accessLevel === 'super_admin' || user?.accessLevel === 'department_admin'

  // Filter state
  const [filters, setFilters] = useState({
    type: "all",
    status: "all",
    location: "all",
    condition: "all",
    priceRange: "all",
    department: "all",
  })

  // Pagination is local UI state; the query key carries it, so changing the page refetches.
  const [currentPage, setCurrentPage] = useState(1)

  const { assets, isLoading, pagination } = useAssets({
    page: currentPage,
    search: debouncedSearchTerm || undefined,
    category: filters.type !== "all" ? filters.type : undefined,
    status: filters.status !== "all" ? filters.status : undefined,
    location: filters.location !== "all" ? filters.location : undefined,
    condition: filters.condition !== "all" ? filters.condition : undefined,
    priceRange: filters.priceRange !== "all" ? filters.priceRange : undefined,
    department: filters.department !== "all" ? filters.department : undefined,
  })

  const { totalPages, totalCount, hasNext, hasPrevious } = pagination

  const { mutateAsync: deleteAsset } = useDeleteAsset()
  const invalidateAssets = useInvalidateAssets()

  const setPage = (page: number) => setCurrentPage(page)
  const nextPage = () => { if (hasNext) setCurrentPage(p => p + 1) }
  const previousPage = () => { if (hasPrevious) setCurrentPage(p => p - 1) }

  // Filter options state to prevent dropdowns from shrinking
  const [filterOptions, setFilterOptions] = useState({
    types: [] as string[],
    locations: [] as string[],
    conditions: [] as string[],
    departments: [] as string[],
  })

  // Fetch stable filter options on mount
  useEffect(() => {
    const fetchOptions = async () => {
      try {
        const token = localStorage.getItem('auth-token')
        const headers: Record<string, string> = { 'Content-Type': 'application/json' }
        if (token) headers['Authorization'] = `Bearer ${token}`
        
        // Filter dropdowns must offer every existing value; the list endpoint caps page
        // size, so page through rather than asking for one huge page.
        const data = await fetchAllListPages('/api/assets', new URLSearchParams(), 'assets', { headers })

        if (data?.success && data.data?.assets) {
          const allData = data.data.assets
          setFilterOptions({
            types: Array.from(new Set(allData.map((a: any) => a.category || a.type))).filter(Boolean) as string[],
            locations: Array.from(new Set(allData.map((a: any) => a.location))).filter(Boolean) as string[],
            conditions: Array.from(new Set(allData.map((a: any) => a.condition))).filter(Boolean) as string[],
            departments: Array.from(new Set(allData.map((a: any) => a.department))).filter(Boolean) as string[],
          })
        }
      } catch (error) {
        console.error('Failed to fetch filter options:', error)
      }
    }
    fetchOptions()
  }, [])



  // Handle filter changes
  const handleFilterChange = (filterKey: string, value: string) => {
    setFilters(prev => ({
      ...prev,
      [filterKey]: value
    }))
    setPage(1)
  }

  // Clear all filters
  const clearFilters = () => {
    setFilters({
      type: "all",
      status: "all",
      location: "all",
      condition: "all",
      priceRange: "all",
      department: "all",
    })
    setSearchTerm("")
    setPage(1)
  }

  // Asset action handlers
  const handleEdit = (asset: Asset) => {
    setSelectedAssetForEdit(asset)
    setIsEditDialogOpen(true)
  }
  
  const handleDelete = async (assetId: string) => {
    if (await confirm({ title: 'Delete Asset', description: 'Are you sure you want to delete this asset?' })) {
      try {
        await deleteAsset(assetId)
      } catch (error) {
        console.error('Error deleting asset:', error)
      }
    }
  }

  const handleEditSuccess = () => {
    setIsEditDialogOpen(false)
    setSelectedAssetForEdit(null)
    invalidateAssets()
  }

  const handleEditCancel = () => {
    setIsEditDialogOpen(false)
    setSelectedAssetForEdit(null)
  }

  const handleStatusChange = () => {
    invalidateAssets()
  }

  const generateAssetsReport = async () => {
    setIsGeneratingReport(true)

    // The report needs EVERY asset, not the current page. This returns them directly — the old code
    // kicked off the store's fetch, slept 100ms, then read the store, and reported the PREVIOUS
    // page's data whenever the request took longer than that.
    // ...and only the assets the CURRENT FILTERS select. `fetchAllAssets` has always accepted
    // filters; it was called with none, so a filtered table produced a report of every asset.
    let allAssetsForReport: Asset[] = []
    try {
      allAssetsForReport = await fetchAllAssets({
        search: debouncedSearchTerm || undefined,
        category: filters.type !== "all" ? filters.type : undefined,
        status: filters.status !== "all" ? filters.status : undefined,
        location: filters.location !== "all" ? filters.location : undefined,
        condition: filters.condition !== "all" ? filters.condition : undefined,
        priceRange: filters.priceRange !== "all" ? filters.priceRange : undefined,
        department: filters.department !== "all" ? filters.department : undefined,
      })
    } catch (error) {
      console.error('Error fetching all assets for report:', error)
      // Fall back to what is already on screen.
      allAssetsForReport = assets
    }

    // Ensure we have data for the report, fallback to current assets if needed
    if (!allAssetsForReport || allAssetsForReport.length === 0) {
      allAssetsForReport = assets
    }

    setReportAssets(allAssetsForReport)
    setIsGeneratingReport(false)
    setIsReportOpen(true)
  }

  return (
    <PageLayout>
      <PageHeader>
        <div className="flex mt-4 justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">All Assets</h1>
            <p className="text-muted-foreground">Browse and manage all assets across your organization</p>
          </div>
          <div className="flex items-center gap-3">
            <Button 
              onClick={generateAssetsReport}
              variant="outline"
              disabled={isGeneratingReport}
            >
              {isGeneratingReport ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <FileText className="mr-2 h-4 w-4" />
              )}
              {isGeneratingReport ? "Preparing..." : "Generate Report"}
            </Button>
            <Button 
              onClick={() => invalidateAssets()}
              variant="outline"
            >
              <Loader2 className="mr-2 h-4 w-4" />
              Refresh Data
            </Button>
            {canModifyAssets && (
              <div className="flex items-center gap-2">
                <ExcelImportDialog
                  onAssetsCreated={(count) => {
                    invalidateAssets()
                  }}
                  trigger={
                    <Button variant="outline" className="flex items-center gap-2">
                      <Upload className="h-4 w-4" />
                      Import from Excel
                    </Button>
                  }
                />
                
                <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                  <DialogTrigger asChild>
                    <Button>
                      <Plus className="mr-2 h-4 w-4" />
                      Add Asset
                    </Button>
                  </DialogTrigger>
              <DialogContent className="max-w-7xl max-h-[90vh] overflow-y-auto">
                <AssetCreationForm 
                  onSuccess={() => {
                    setIsDialogOpen(false)
                    invalidateAssets()
                  }}
                  onCancel={() => setIsDialogOpen(false)}
                />
              </DialogContent>
                </Dialog>
              </div>
            )}
          </div>
        </div>

        {/* Search and Filters — shared FilterBar so the layout matches /employees */}
        <FilterBar
          search={searchTerm}
          onSearchChange={(value) => { setSearchTerm(value); setPage(1) }}
          searchPlaceholder="Search all assets..."
          activeCount={[
            searchTerm !== "",
            filters.type !== "all",
            filters.status !== "all",
            filters.department !== "all",
            filters.condition !== "all",
            filters.location !== "all",
          ].filter(Boolean).length}
          onClear={clearFilters}
          columns="md:grid-cols-2 lg:grid-cols-3"
        >
            <div className="space-y-2">
              <Label>Asset Type</Label>
              <Select value={filters.type} onValueChange={(value) => handleFilterChange("type", value)}>
                <SelectTrigger>
                  <SelectValue placeholder="All types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {filterOptions.types.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={filters.status} onValueChange={(value) => handleFilterChange("status", value)}>
                <SelectTrigger>
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="operational">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-green-500"></div>
                      Operational
                    </div>
                  </SelectItem>
                  <SelectItem value="maintenance">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full bg-yellow-500"></div>
                      Maintenance
                    </div>
                  </SelectItem>
                  <SelectItem value="available">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full bg-teal-500"></div>
                      Available
                    </div>
                  </SelectItem>
                  <SelectItem value="out-of-service">
                    <div className="flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full bg-red-500"></div>
                      Out of Service
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Location</Label>
              <Select value={filters.location} onValueChange={(value) => handleFilterChange("location", value)}>
                <SelectTrigger>
                  <SelectValue placeholder="All locations" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All locations</SelectItem>
                  {filterOptions.locations.map((location) => (
                    <SelectItem key={location} value={location}>
                      {location}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Condition</Label>
              <Select value={filters.condition} onValueChange={(value) => handleFilterChange("condition", value)}>
                <SelectTrigger>
                  <SelectValue placeholder="All conditions" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All conditions</SelectItem>
                  {filterOptions.conditions.map((condition) => (
                    <SelectItem key={condition} value={condition}>
                      {condition.charAt(0).toUpperCase() + condition.slice(1)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Price Range</Label>
              <Select value={filters.priceRange} onValueChange={(value) => handleFilterChange("priceRange", value)}>
                <SelectTrigger>
                  <SelectValue placeholder="All prices" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All prices</SelectItem>
                  <SelectItem value="0-1000">$0 - $1,000</SelectItem>
                  <SelectItem value="1001-5000">$1,001 - $5,000</SelectItem>
                  <SelectItem value="5001-10000">$5,001 - $10,000</SelectItem>
                  <SelectItem value="10001-50000">$10,001 - $50,000</SelectItem>
                  <SelectItem value="50001">$50,000+</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Department</Label>
              <Select value={filters.department} onValueChange={(value) => handleFilterChange("department", value)}>
                <SelectTrigger>
                  <SelectValue placeholder="All departments" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All departments</SelectItem>
                  {filterOptions.departments.map((department) => (
                    <SelectItem key={department} value={department}>
                      {department}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
        </FilterBar>

        {/* Results count */}
        <div className="text-sm text-muted-foreground">
          Showing {assets.length} of {totalCount} assets (Page {currentPage} of {totalPages})
        </div>
      </PageHeader>

      <PageContent>
        {isLoading ? (
          // Skeleton rows inside the table keep the header mounted, so the layout does not jump
          // when the rows arrive (was a centred spinner with no table).
          <AssetListTable assets={[]} isLoading canModify={canModifyAssets} />
        ) : (
          <>
            <AssetListTable 
              assets={assets} 
              onEdit={canModifyAssets ? handleEdit : undefined} 
              onDelete={canModifyAssets ? handleDelete : undefined} 
              onStatusChange={handleStatusChange}
              canModify={canModifyAssets}
            />
            {assets.length === 0 && (
              <p className="text-center text-muted-foreground py-8">No assets found matching your search and filters.</p>
            )}
          </>
        )}
        
        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex justify-center mt-6">
            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious 
                    href="#"
                    onClick={(e) => {
                      e.preventDefault()
                      if (hasPrevious) {
                        previousPage()
                      }
                    }}
                    className={!hasPrevious ? "pointer-events-none opacity-50" : "cursor-pointer"}
                  />
                </PaginationItem>
                
                {/* Page numbers */}
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let pageNum
                  if (totalPages <= 5) {
                    pageNum = i + 1
                  } else if (currentPage <= 3) {
                    pageNum = i + 1
                  } else if (currentPage >= totalPages - 2) {
                    pageNum = totalPages - 4 + i
                  } else {
                    pageNum = currentPage - 2 + i
                  }
                  
                  return (
                    <PaginationItem key={pageNum}>
                      <PaginationLink
                        href="#"
                        onClick={(e) => {
                          e.preventDefault()
                          setPage(pageNum)
                        }}
                        isActive={currentPage === pageNum}
                        className="cursor-pointer"
                      >
                        {pageNum}
                      </PaginationLink>
                    </PaginationItem>
                  )
                })}
                
                {totalPages > 5 && currentPage < totalPages - 2 && (
                  <PaginationItem>
                    <PaginationEllipsis />
                  </PaginationItem>
                )}
                
                <PaginationItem>
                  <PaginationNext 
                    href="#"
                    onClick={(e) => {
                      e.preventDefault()
                      if (hasNext) {
                        nextPage()
                      }
                    }}
                    className={!hasNext ? "pointer-events-none opacity-50" : "cursor-pointer"}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        )}
      </PageContent>

      {/* Edit Asset Dialog */}
      {canModifyAssets && (
        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent className="max-w-7xl max-h-[90vh] overflow-y-auto">
            <DialogHeader className="sr-only">
              <DialogTitle>
                Edit Asset {selectedAssetForEdit?.name || ''}
              </DialogTitle>
            </DialogHeader>
            {selectedAssetForEdit && (
              <AssetEditForm
                asset={selectedAssetForEdit}
                onSuccess={handleEditSuccess}
                onCancel={handleEditCancel}
              />
            )}
          </DialogContent>
        </Dialog>
      )}

      {/* Assets Overall Report Popup Wrapper Component */}
      <AssetsOverallReport 
        assets={reportAssets} 
        isOpen={isReportOpen} 
        onClose={() => setIsReportOpen(false)} 
      />

      {dialog}
    </PageLayout>
  )
}
