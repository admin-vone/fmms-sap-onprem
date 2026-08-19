import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogBody, DialogFooter } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Search, Package, Plus, Barcode, CheckCircle, X } from "lucide-react"
import type { Part } from "@/types/part"
import type { Department } from "@/types/department"
import type { Location } from "@/types/location"
import { PartImageUpload } from "@/components/parts/part-image-upload"

/**
 * The part create/edit form. Extracted verbatim from app/parts/page.tsx (P8 god-file split).
 * Fully self-contained: all data arrives via props, so this is a straight move with no behaviour
 * change. It owns only its local UI state (new-category input, the linked-assets picker dialog).
 */
export function PartFormStandalone({
  isEdit = false,
  formData,
  onInputChange,
  onCancel,
  onSubmit,
  departments,
  locations,
  currentUserDepartment,
  isSuperAdmin,
  availableAssets,
  existingCategories,
  onAddNewCategory,
  validationErrors = {},
}: {
  isEdit?: boolean
  formData: Partial<Part>
  onInputChange: (field: keyof Part, value: any) => void
  onCancel: () => void
  onSubmit: () => void
  departments: Department[]
  locations: Location[]
  currentUserDepartment: string
  isSuperAdmin: boolean
  availableAssets: Array<{ id: string; name: string; department: string }>
  existingCategories: string[]
  onAddNewCategory: (categoryName: string) => void
  validationErrors?: Record<string, string>
}) {
  const [showNewCategoryInput, setShowNewCategoryInput] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState("")
  const [selectedAssets, setSelectedAssets] = useState<Array<{ assetId: string; assetName: string; assetDepartment: string; quantityInAsset: number }>>(
    formData.linkedAssets || []
  )
  const [assetSearchTerm, setAssetSearchTerm] = useState("")
  const [isAssetDialogOpen, setIsAssetDialogOpen] = useState(false)
  const [filteredAssets, setFilteredAssets] = useState<Array<{ id: string; name: string; department: string }>>([])

  // Update selectedAssets when formData.linkedAssets changes (for edit mode)
  useEffect(() => {
    if (formData.linkedAssets) {
      setSelectedAssets(formData.linkedAssets)
    }
  }, [formData.linkedAssets])

  // Filter assets based on selected department and search term
  useEffect(() => {
    const departmentAssets = availableAssets.filter(asset => 
      asset.department === (formData.department || currentUserDepartment)
    )
    
    const searchFiltered = departmentAssets.filter(asset =>
      asset.name.toLowerCase().includes(assetSearchTerm.toLowerCase()) ||
      asset.id.toLowerCase().includes(assetSearchTerm.toLowerCase())
    )
    
    setFilteredAssets(searchFiltered)
  }, [availableAssets, formData.department, currentUserDepartment, assetSearchTerm])

  const handleAddNewCategory = () => {
    if (newCategoryName.trim()) {
      const categoryName = newCategoryName.trim()
      onInputChange('category', categoryName)
      onAddNewCategory(categoryName) // Add to parent's newly added categories
      setNewCategoryName("")
      setShowNewCategoryInput(false)
    }
  }

  const handleAssetToggle = (asset: { id: string; name: string; department: string }) => {
    const existingAsset = selectedAssets.find(a => a.assetId === asset.id)
    
    if (existingAsset) {
      // Remove asset
      const updatedAssets = selectedAssets.filter(a => a.assetId !== asset.id)
      setSelectedAssets(updatedAssets)
      onInputChange('linkedAssets', updatedAssets)
    } else {
      // Add asset
      const newAsset = {
        assetId: asset.id,
        assetName: asset.name,
        assetDepartment: asset.department,
        quantityInAsset: 1
      }
      const updatedAssets = [...selectedAssets, newAsset]
      setSelectedAssets(updatedAssets)
      onInputChange('linkedAssets', updatedAssets)
    }
  }

  const handleAssetQuantityChange = (assetId: string, quantity: number) => {
    const updatedAssets = selectedAssets.map(asset =>
      asset.assetId === assetId ? { ...asset, quantityInAsset: quantity } : asset
    )
    setSelectedAssets(updatedAssets)
    onInputChange('linkedAssets', updatedAssets)
  }

  const isAssetSelected = (assetId: string) => {
    return selectedAssets.some(a => a.assetId === assetId)
  }

  const getAssetQuantity = (assetId: string) => {
    const asset = selectedAssets.find(a => a.assetId === assetId)
    return asset?.quantityInAsset || 1
  }

  return (
    <>
      <DialogBody className="grid gap-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="partNumber">Part Number *</Label>
          <Input
            id="partNumber"
            value={formData.partNumber || ""}
            onChange={(e) => onInputChange('partNumber', e.target.value)}
            placeholder="e.g., HF-200-01"
            className={validationErrors.partNumber ? "border-red-500 focus:border-red-500" : ""}
          />
          {validationErrors.partNumber && (
            <p className="text-sm text-red-500">{validationErrors.partNumber}</p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="name">Part Name *</Label>
          <Input
            id="name"
            value={formData.name || ""}
            onChange={(e) => onInputChange('name', e.target.value)}
            placeholder="e.g., Hydraulic Filter"
            className={validationErrors.name ? "border-red-500 focus:border-red-500" : ""}
          />
          {validationErrors.name && (
            <p className="text-sm text-red-500">{validationErrors.name}</p>
          )}
        </div>
      </div>
      
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="sku">SKU Code *</Label>
          <div className="relative">
            <Barcode className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              id="sku"
              value={formData.sku || ""}
              onChange={(e) => onInputChange('sku', e.target.value)}
              placeholder="e.g., SKU-HF200"
              className={`pl-8 ${validationErrors.sku ? "border-red-500 focus:border-red-500" : ""}`}
            />
          </div>
          {validationErrors.sku && (
            <p className="text-sm text-red-500">{validationErrors.sku}</p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="materialCode">Material Code *</Label>
          <Input
            id="materialCode"
            value={formData.materialCode || ""}
            onChange={(e) => onInputChange('materialCode', e.target.value)}
            placeholder="e.g., MAT-HYD-FLT"
            className={validationErrors.materialCode ? "border-red-500 focus:border-red-500" : ""}
          />
          {validationErrors.materialCode && (
            <p className="text-sm text-red-500">{validationErrors.materialCode}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="description">Description</Label>
          <Input
            id="description"
            value={formData.description || ""}
            onChange={(e) => onInputChange('description', e.target.value)}
            placeholder="Brief description of the part"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="hyperlink">External Link</Label>
          <Input
            id="hyperlink"
            type="url"
            value={formData.hyperlink || ""}
            onChange={(e) => onInputChange('hyperlink', e.target.value)}
            placeholder="https://example.com/specifications"
          />
          <p className="text-xs text-muted-foreground">
            Link to external documentation, specifications, or manuals
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        <div className="space-y-2">
          <Label htmlFor="category">Category *</Label>
          <div className="flex gap-2">
            <select
              id="category"
              value={formData.category || ""}
              onChange={(e) => onInputChange('category', e.target.value)}
              className={`flex-1 px-3 py-2 border border-input bg-background rounded-md text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-placeholder focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${validationErrors.category ? "border-red-500 focus:border-red-500" : ""}`}
              aria-label="Select part category"
            >
              <option value="">Select category</option>
              {existingCategories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowNewCategoryInput(!showNewCategoryInput)}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          {validationErrors.category && (
            <p className="text-sm text-red-500">{validationErrors.category}</p>
          )}
          {showNewCategoryInput && (
            <div className="flex gap-2 mt-2">
              <Input
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Enter new category name"
                className="flex-1"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddNewCategory}
              >
                Add
              </Button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="department">Department *</Label>
          <select
            id="department"
            value={formData.department || ""}
            onChange={(e) => onInputChange('department', e.target.value)}
            className={`w-full px-3 py-2 border border-input bg-background rounded-md text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-placeholder focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${validationErrors.department ? "border-red-500 focus:border-red-500" : ""}`}
            disabled={!isSuperAdmin}
            aria-label="Select department"
          >
            <option value="">Select department</option>
            {isSuperAdmin
              ? departments.map((dept) => (
                  <option key={dept.id} value={dept.name}>
                    {dept.name}
                  </option>
                ))
              : (
                  <option value={currentUserDepartment}>
                    {currentUserDepartment}
                  </option>
                )
            }
          </select>
          {validationErrors.department && (
            <p className="text-sm text-red-500">{validationErrors.department}</p>
          )}
          {!isSuperAdmin && (
            <p className="text-sm text-muted-foreground">
              Department is auto-selected based on your role
            </p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="location" className={validationErrors.location ? "text-red-500" : ""}>Location</Label>
          <Select value={formData.location || "none"} onValueChange={(value) => onInputChange('location', value === "none" ? "" : value)}>
            <SelectTrigger className={validationErrors.location ? "border-red-500 focus:ring-red-500" : ""}>
              <SelectValue placeholder="Select location" />
            </SelectTrigger>
            <SelectContent className="max-h-[300px]">
              <SelectItem value="none">No location assigned</SelectItem>
              {locations
                .filter(location => 
                  isSuperAdmin || 
                  location.department === (formData.department || currentUserDepartment)
                )
                .map((location) => (
                <SelectItem key={location.id} value={location.name}>
                  {location.name} - {location.type}
                  {location.code && ` (${location.code})`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {locations.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No locations available. Contact admin to add locations.
            </p>
          )}
          {validationErrors.location && (
            <p className="text-sm text-red-500">{validationErrors.location}</p>
          )}
        </div>
        <div className="space-y-2 col-span-2 pt-2">
          <Label htmlFor="place">Exact Location <span className="text-muted-foreground font-normal">(Optional)</span></Label>
          <Input
            id="place"
            value={formData.place || ""}
            onChange={(e) => onInputChange('place', e.target.value)}
            placeholder="e.g., 3rd Floor warehouse in Rack 34"
          />
        </div>
      </div>

      {/* Enhanced Linked Assets Section */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          {/* Optional: a consumable, general stock, or a part bought before its asset exists all
              legitimately have no link. The asterisk and the red styling below came from a UI-only
              rule that made existing unlinked parts uneditable. */}
          <Label>Linked Assets <span className="font-normal text-muted-foreground">(Optional)</span></Label>
          <Dialog open={isAssetDialogOpen} onOpenChange={setIsAssetDialogOpen}>
            <DialogTrigger asChild>
              <Button 
                type="button" 
                variant="outline" 
                size="sm" 
                className="flex items-center gap-2"
              >
                <Package className="h-4 w-4" />
                Select Assets ({selectedAssets.length})
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl max-h-[80vh] overflow-hidden flex flex-col">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Package className="h-5 w-5" />
                  Select Assets to Link
                </DialogTitle>
                <DialogDescription>
                  Available assets in {formData.department || currentUserDepartment} department
                </DialogDescription>
              </DialogHeader>
              
              <div className="flex-1 flex flex-col gap-4 overflow-hidden">
                {/* Search Bar */}
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search assets by name or ID..."
                    value={assetSearchTerm}
                    onChange={(e) => setAssetSearchTerm(e.target.value)}
                    className="pl-10"
                  />
                </div>

                {/* Assets Table */}
                <div className="flex-1 overflow-auto glass-table rounded-md">
                  <Table>
                    <TableHeader className="sticky top-0 bg-background">
                      <TableRow>
                        <TableHead className="w-12">Select</TableHead>
                        <TableHead>Asset Name</TableHead>
                        <TableHead>Department</TableHead>
                        <TableHead className="w-24">Quantity</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredAssets.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                            {assetSearchTerm ? 
                              `No assets found matching "${assetSearchTerm}"` : 
                              `No assets available in ${formData.department || currentUserDepartment} department`
                            }
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredAssets.map((asset) => {
                          const isSelected = isAssetSelected(asset.id)
                          return (
                            <TableRow key={asset.id} className={isSelected ? "bg-muted/50" : ""}>
                              <TableCell>
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => handleAssetToggle(asset)}
                                  className="rounded"
                                />
                              </TableCell>
                              <TableCell className="font-medium">{asset.name}</TableCell>
                              <TableCell>{asset.department}</TableCell>
                              <TableCell>
                                {isSelected ? (
                                  <Input
                                    type="number"
                                    min="1"
                                    value={getAssetQuantity(asset.id)}
                                    onChange={(e) => {
                                      const value = parseInt(e.target.value) || 1
                                      handleAssetQuantityChange(asset.id, value)
                                    }}
                                    className="w-20 h-8 text-sm"
                                  />
                                ) : (
                                  <span className="text-muted-foreground">-</span>
                                )}
                              </TableCell>
                            </TableRow>
                          )
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>

                {/* Summary */}
                <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span>
                    Showing {filteredAssets.length} of {availableAssets.filter(asset => 
                      asset.department === (formData.department || currentUserDepartment)
                    ).length} assets
                  </span>
                  <span>
                    {selectedAssets.length} asset{selectedAssets.length !== 1 ? 's' : ''} selected
                  </span>
                </div>
              </div>

              {/*
                A way OUT of the picker. This dialog had no footer at all, so the only way to finish
                choosing assets was to click outside it or hit the X — both of which read as
                "cancel", not "confirm", even though the selection had already been applied.
                Selection is applied live as each row is ticked, so this button only closes; it is
                labelled Done rather than Save to avoid implying an extra commit step.
              */}
              <DialogFooter>
                <Button type="button" onClick={() => setIsAssetDialogOpen(false)}>
                  Done{selectedAssets.length > 0 ? ` (${selectedAssets.length})` : ''}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {/* Selected Assets Display */}
        {selectedAssets.length > 0 && (
          <Card className="glass-card"
          >
            <CardHeader className="pb-3">
              <CardTitle className="text-sm flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-green-600" />
                Selected Assets ({selectedAssets.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                {selectedAssets.map((asset) => (
                  <div key={asset.assetId} className="flex items-center justify-between p-2 border rounded-md bg-muted/30">
                    <div className="flex items-center gap-2">
                      <Package className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <div className="text-sm font-medium">{asset.assetName}</div>
                        <div className="text-xs text-muted-foreground">{asset.assetDepartment}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="text-xs">
                        Qty: {asset.quantityInAsset}
                      </Badge>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleAssetToggle({ 
                          id: asset.assetId, 
                          name: asset.assetName, 
                          department: asset.assetDepartment 
                        })}
                        className="h-6 w-6 p-0 text-red-500 hover:text-red-700"
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {selectedAssets.length === 0 && (
          <div className="text-center py-8 text-muted-foreground border rounded-md">
            <Package className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">No assets linked</p>
            <p className="text-xs">Click "Select Assets" to link this part to assets</p>
          </div>
        )}
        
        {/* Validation Error Message */}
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="space-y-2">
          <Label htmlFor="quantity" className={validationErrors.quantity ? "text-red-500" : ""}>Current Quantity</Label>
          <Input
            id="quantity"
            type="number"
            value={formData.quantity === 0 ? '' : formData.quantity?.toString() || ''}
            onChange={(e) => {
              const value = e.target.value === '' ? 0 : parseInt(e.target.value) || 0;
              onInputChange('quantity', value);
            }}
            onBlur={(e) => {
              if (e.target.value === '') {
                onInputChange('quantity', 0);
              }
            }}
            placeholder="0"
            min="0"
            className={validationErrors.quantity ? "border-red-500 focus:border-red-500" : ""}
          />
          {validationErrors.quantity && (
            <p className="text-sm text-red-500">{validationErrors.quantity}</p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="minStockLevel" className={validationErrors.minStockLevel ? "text-red-500" : ""}>Minimum Stock Level</Label>
          <Input
            id="minStockLevel"
            type="number"
            value={formData.minStockLevel === 0 ? '' : formData.minStockLevel?.toString() || ''}
            onChange={(e) => {
              const value = e.target.value === '' ? 0 : parseInt(e.target.value) || 0;
              onInputChange('minStockLevel', value);
            }}
            onBlur={(e) => {
              if (e.target.value === '') {
                onInputChange('minStockLevel', 0);
              }
            }}
            placeholder="0"
            min="0"
            className={validationErrors.minStockLevel ? "border-red-500 focus:border-red-500" : ""}
          />
          {validationErrors.minStockLevel && (
            <p className="text-sm text-red-500">{validationErrors.minStockLevel}</p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="unitPrice" className={validationErrors.unitPrice ? "text-red-500" : ""}>Unit Price (S$)</Label>
          <Input
            id="unitPrice"
            type="number"
            step="0.01"
            value={formData.unitPrice === 0 ? '' : formData.unitPrice?.toString() || ''}
            onChange={(e) => {
              const value = e.target.value === '' ? 0 : parseFloat(e.target.value) || 0;
              onInputChange('unitPrice', value);
            }}
            onBlur={(e) => {
              if (e.target.value === '') {
                onInputChange('unitPrice', 0);
              }
            }}
            placeholder="0.00"
            min="0"
            className={validationErrors.unitPrice ? "border-red-500 focus:border-red-500" : ""}
          />
          {validationErrors.unitPrice && (
            <p className="text-sm text-red-500">{validationErrors.unitPrice}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="supplier">Supplier *</Label>
          <Input
            id="supplier"
            value={formData.supplier || ""}
            onChange={(e) => onInputChange('supplier', e.target.value)}
            placeholder="Enter supplier name"
            className={validationErrors.supplier ? "border-red-500 focus:border-red-500" : ""}
          />
          {validationErrors.supplier && (
            <p className="text-sm text-red-500">{validationErrors.supplier}</p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="status">Status</Label>
          <select
            id="status"
            value={formData.status || "active"}
            onChange={(e) => onInputChange('status', e.target.value)}
            className="w-full px-3 py-2 border border-input bg-background rounded-md text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-placeholder focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="Select part status"
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="discontinued">Discontinued</option>
          </select>
        </div>
      </div>

      {/* Part Image Upload */}
      <PartImageUpload
        formData={formData}
        onChange={onInputChange}
        validationErrors={validationErrors}
      />

      {/* Vendor and Procurement Information */}
      <div className="space-y-4">
        <div className="border-t pt-4">
          <h4 className="text-sm font-medium text-foreground mb-3">Vendor & Procurement Information</h4>
        </div>
        
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="purchaseOrderNumber">Purchase Order Number</Label>
            <Input
              id="purchaseOrderNumber"
              value={formData.purchaseOrderNumber || ""}
              onChange={(e) => onInputChange('purchaseOrderNumber', e.target.value)}
              placeholder="e.g., PO-2024-001"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="vendorName">Vendor Name</Label>
            <Input
              id="vendorName"
              value={formData.vendorName || ""}
              onChange={(e) => onInputChange('vendorName', e.target.value)}
              placeholder="Enter vendor name"
            />
          </div>
        </div>
        
        <div className="space-y-2">
          <Label htmlFor="vendorContact">Vendor Contact</Label>
          <Input
            id="vendorContact"
            value={formData.vendorContact || ""}
            onChange={(e) => onInputChange('vendorContact', e.target.value)}
            placeholder="Enter vendor contact information"
          />
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="flex items-center space-x-2">
          <input
            type="checkbox"
            id="isStockItem"
            checked={formData.isStockItem ?? true}
            onChange={(e) => onInputChange('isStockItem', e.target.checked)}
            className="rounded"
          />
          <Label htmlFor="isStockItem" className="text-sm">Stock Item</Label>
        </div>
        <div className="flex items-center space-x-2">
          <input
            type="checkbox"
            id="isCritical"
            checked={formData.isCritical ?? false}
            onChange={(e) => onInputChange('isCritical', e.target.checked)}
            className="rounded"
          />
          <Label htmlFor="isCritical" className="text-sm">Critical Part</Label>
        </div>
      </div>
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" onClick={onSubmit}>
          {isEdit ? "Update Part" : "Create Part"}
        </Button>
      </DialogFooter>
    </>
  )
}
