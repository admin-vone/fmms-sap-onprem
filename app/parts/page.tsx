"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Package, AlertTriangle, Plus, FileText, Activity } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { LoadingSpinner } from "@/components/loading-spinner"
import { PageLayout, PageHeader, PageContent } from "@/components/page-layout"
import { PartsInventoryReport } from "@/components/parts/parts-inventory-report"
import { InventoryHistoryDialog } from "@/components/parts/inventory-history-dialog"
import { PartsDetailDialog } from "@/components/parts/parts-detail-dialog"
import { LogTrackingTab } from "@/components/common/log-tracking-tab"
import { PartFormStandalone } from "@/components/parts/part-form"
import { PartsTable } from "@/components/parts/parts-table"
import { PartsFilters } from "@/components/parts/parts-filters"
import { usePartsPage } from "@/hooks/use-parts-page"

export default function PartsPage() {
  const {
    searchTerm, setSearchTerm,
    departmentFilter, setDepartmentFilter,
    categoryFilter, setCategoryFilter,
    stockFilter, setStockFilter,
    locationFilter, setLocationFilter,
    parts,
    isLoading,
    isCreateDialogOpen, setIsCreateDialogOpen,
    isEditDialogOpen, setIsEditDialogOpen,
    isReportOpen, setIsReportOpen,
    isInventoryHistoryOpen, setIsInventoryHistoryOpen,
    historyPart,
    isDetailDialogOpen, setIsDetailDialogOpen,
    selectedPartForDetail,
    departments,
    locations,
    availableAssets,
    validationErrors, setValidationErrors,
    showVendorColumns, setShowVendorColumns,
    activeTab, setActiveTab,
    formData,
    filteredParts,
    totalParts, lowStockParts, totalValue,
    handleInputChange,
    handleAddNewCategory,
    handleSubmit,
    handleEdit,
    handleDelete,
    handleViewHistory,
    handleViewDetail,
    getStockStatus,
    user,
    isAdmin, isSuperAdmin, canCreateParts,
    existingCategories,
    uniqueDepartments, uniqueCategories, uniqueLocations,
    locationSearch, setLocationSearch,
    dialog,
  } = usePartsPage()

  /** Declared once, rendered inside whichever tab is active — see the note in PageContent. */
  const tabStrip = (
    <TabsList className="grid w-fit grid-cols-2">
      <TabsTrigger value="inventory" className="flex items-center gap-2">
        <Package className="h-4 w-4" />
        Inventory Management
      </TabsTrigger>
      <TabsTrigger value="log-tracking" className="flex items-center gap-2">
        <Activity className="h-4 w-4" />
        Activity Log
      </TabsTrigger>
    </TabsList>
  )

  if (isLoading) {
  return (
      <PageLayout>
        <div className="flex justify-center items-center py-12">
          <LoadingSpinner />
        </div>
      </PageLayout>
    )
  }

  return (
    <PageLayout>
      <PageHeader>
          <div className="flex mt-4 justify-between items-center">
            <div>
            <h1 className="text-3xl font-bold tracking-tight">Parts & Inventory Management</h1>
            <p className="text-muted-foreground">Manage your spare parts inventory with SKU and material codes</p>
            </div>
          <div className="flex items-center gap-3">
            <Button 
              onClick={() => setIsReportOpen(true)}
              variant="outline"
            >
              <FileText className="mr-2 h-4 w-4" />
              Generate Report
            </Button>
            {/* {user?.accessLevel === 'super_admin' && (
              <Button 
                onClick={syncPartsFromAssets}
                variant="outline"
                disabled={isLoading}
              >
                <RefreshCw className={`mr-2 h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                Sync from Assets
              </Button>
            )} */}
            {canCreateParts && (
              <Dialog open={isCreateDialogOpen} onOpenChange={(open) => {
                setIsCreateDialogOpen(open)
                if (open) {
                  setValidationErrors({}) // Clear validation errors when opening
                }
              }}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="mr-2 h-4 w-4" />
                    Add Part
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>Create New Part</DialogTitle>
                    <DialogDescription>
                      Add a new part to your inventory system
                    </DialogDescription>
                  </DialogHeader>
                  <PartFormStandalone
                    formData={formData}
                    onInputChange={handleInputChange}
                    onCancel={() => setIsCreateDialogOpen(false)}
                    onSubmit={() => handleSubmit(false)}
                    departments={departments}
                    locations={locations}
                    currentUserDepartment={user?.department || ""}
                    isSuperAdmin={isSuperAdmin}
                    availableAssets={availableAssets}
                    existingCategories={existingCategories}
                    onAddNewCategory={handleAddNewCategory}
                    validationErrors={validationErrors}
                  />
                </DialogContent>
              </Dialog>
            )}
          </div>
        </div>
      </PageHeader>

        <PageContent>
        {/* Reading order is stats → filter → tabs → table. The strip is declared once above and
            rendered inside each tab, because it used to sit at the top of `Tabs` — above the
            filter it does not control and above the summary cards. */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsContent value="inventory" className="mt-0">
            {/* Summary Cards */}
            <div className="grid gap-4 md:grid-cols-3 mb-6">
          <Card className="glass-card"
          >
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Parts</CardTitle>
              <Package className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{totalParts}</div>
              <p className="text-xs text-muted-foreground">Active inventory items</p>
            </CardContent>
          </Card>
          <Card className="glass-card"
          >
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Low Stock Alert</CardTitle>
              <AlertTriangle className="h-4 w-4 text-red-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">{lowStockParts}</div>
              <p className="text-xs text-muted-foreground">Parts need attention</p>
            </CardContent>
          </Card>
          <Card className="glass-card"
          >
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Inventory Value</CardTitle>
              <Package className="h-4 w-4 text-teal-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-teal-600">S${totalValue.toFixed(2)}</div>
              <p className="text-xs text-muted-foreground">Current stock value</p>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <PartsFilters
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          departmentFilter={departmentFilter}
          setDepartmentFilter={setDepartmentFilter}
          uniqueDepartments={uniqueDepartments}
          categoryFilter={categoryFilter}
          setCategoryFilter={setCategoryFilter}
          uniqueCategories={uniqueCategories}
          locationFilter={locationFilter}
          setLocationFilter={setLocationFilter}
          uniqueLocations={uniqueLocations}
          locationSearch={locationSearch}
          setLocationSearch={setLocationSearch}
          stockFilter={stockFilter}
          setStockFilter={setStockFilter}
          showVendorColumns={showVendorColumns}
          setShowVendorColumns={setShowVendorColumns}
        />

        {/* Tabs sit under the filter, directly above the table they switch. */}
        <div className="mb-4">{tabStrip}</div>

        {/* Parts Table */}
        <PartsTable
          filteredParts={filteredParts}
          isAdmin={isAdmin}
          showVendorColumns={showVendorColumns}
          getStockStatus={getStockStatus}
          handleViewDetail={handleViewDetail}
          handleViewHistory={handleViewHistory}
          handleEdit={handleEdit}
          handleDelete={handleDelete}
        />
            </TabsContent>

            <TabsContent value="log-tracking" className="mt-0">
              <div className="mb-4">{tabStrip}</div>
              <LogTrackingTab 
                module="parts"
                className="mb-6"
              />
            </TabsContent>
          </Tabs>
        </PageContent>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Part</DialogTitle>
            <DialogDescription>
              Update part information
            </DialogDescription>
          </DialogHeader>
          <PartFormStandalone
            isEdit
            formData={formData}
            onInputChange={handleInputChange}
            onCancel={() => setIsEditDialogOpen(false)}
            onSubmit={() => handleSubmit(true)}
            departments={departments}
            locations={locations}
            currentUserDepartment={user?.department || ""}
            isSuperAdmin={isSuperAdmin}
            availableAssets={availableAssets}
            existingCategories={existingCategories}
            onAddNewCategory={handleAddNewCategory}
            validationErrors={validationErrors}
          />
        </DialogContent>
      </Dialog>

      {/* Parts Inventory Report.
          The table renders `filteredParts`; the report received the unfiltered list, so a filtered
          view produced a report of everything. Both now read the same array. */}
      {isReportOpen && (
        <PartsInventoryReport
          parts={filteredParts}
          showVendorColumns={showVendorColumns}
          onClose={() => setIsReportOpen(false)}
        />
      )}

      {/* Inventory History Dialog */}
      <InventoryHistoryDialog
        open={isInventoryHistoryOpen}
        onOpenChange={setIsInventoryHistoryOpen}
        part={historyPart}
      />

      {/* Parts Detail Dialog */}
      <PartsDetailDialog
        isOpen={isDetailDialogOpen}
        onClose={() => setIsDetailDialogOpen(false)}
        part={selectedPartForDetail}
        onEdit={handleEdit}
        onDelete={handleDelete}
        onViewHistory={handleViewHistory}
      />
      {dialog}
    </PageLayout>
  )
}
