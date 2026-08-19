import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Package, MoreHorizontal, Eye, History, Edit, Trash2 } from "lucide-react"
import Image from "next/image"
import { memo, type ReactNode } from "react"
import type { Part } from "@/types/part"

/**
 * The parts inventory table. Extracted verbatim from app/parts/page.tsx (P8 god-file split;
 * the P1 finding flagged that the page re-implemented a parts table inline). Prop names match the
 * identifiers the JSX already used (filteredParts, getStockStatus, handle*) so the block is byte-
 * identical — zero behaviour change. This is the DISPLAY table; the dead components/parts-list-table.tsx
 * mock was a different thing and was deleted in Pass 23.
 */
interface PartsTableProps {
  filteredParts: Part[]
  isAdmin: boolean
  showVendorColumns: boolean
  getStockStatus: (part: Part) => { icon: ReactNode; badge: ReactNode }
  handleViewDetail: (part: Part) => void
  handleViewHistory: (part: Part) => void
  handleEdit: (part: Part) => void
  handleDelete: (partId: string) => void
}

// Memoized: skips re-rendering the (paginated) rows when the parts page re-renders with unchanged props
// (the page memoizes `filteredParts` and useCallback-wraps the handlers, so the shallow compare holds).
export const PartsTable = memo(function PartsTable({ filteredParts, isAdmin, showVendorColumns, getStockStatus, handleViewDetail, handleViewHistory, handleEdit, handleDelete }: PartsTableProps) {
  return (
        <Card className="glass-card"
        >
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Package className="h-4 w-4" />
              Parts Inventory ({filteredParts.length})
            </CardTitle>
            <CardDescription>
              Complete parts inventory with SKU and material codes
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-auto max-w-full max-h-[600px] glass-table rounded-lg scrollbar-hide">
              <div className="min-w-[1400px]">
                <Table>
                  <TableHeader className="sticky top-0 bg-background z-10 shadow-sm">
                    <TableRow>
                      <TableHead className="text-xs font-medium py-2 min-w-[80px]">Image</TableHead>
                      <TableHead className="text-xs font-medium py-2 min-w-[120px] sticky left-0 bg-background z-20 border-r">Part Details</TableHead>
                      <TableHead className="text-xs font-medium py-2 min-w-[80px]">SKU</TableHead>
                      <TableHead className="text-xs font-medium py-2 min-w-[100px]">Material Code</TableHead>
                      <TableHead className="text-xs font-medium py-2 min-w-[80px]">Category</TableHead>
                      <TableHead className="text-xs font-medium py-2 min-w-[80px]">Location</TableHead>
                      <TableHead className="text-xs font-medium py-2 min-w-[100px]">Linked Assets</TableHead>
                      <TableHead className="text-xs font-medium py-2 min-w-[80px]">Stock Status</TableHead>
                      <TableHead className="text-xs font-medium py-2 min-w-[60px]">Quantity</TableHead>
                      <TableHead className="text-xs font-medium py-2 min-w-[90px]">Unit Price</TableHead>
                      {showVendorColumns && <TableHead className="text-xs font-medium py-2 min-w-[80px]">Total Value</TableHead>}
                      {showVendorColumns && <TableHead className="text-xs font-medium py-2 min-w-[100px]">Supplier</TableHead>}
                      {showVendorColumns && <TableHead className="text-xs font-medium py-2 min-w-[80px]">Purchase Order</TableHead>}
                      {showVendorColumns && <TableHead className="text-xs font-medium py-2 min-w-[100px]">Vendor Name</TableHead>}
                      {showVendorColumns && <TableHead className="text-xs font-medium py-2 min-w-[130px]">Vendor Contact</TableHead>}
                      {isAdmin && <TableHead className="text-xs font-medium py-2 min-w-[100px] sticky right-0 bg-background z-20 border-l">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                <TableBody>
                  {filteredParts.map((part) => {
                    const stockStatus = getStockStatus(part)
                    return (
                      <TableRow key={part.id} className="hover:bg-muted/50 cursor-pointer" onClick={() => handleViewDetail(part)}>
                        <TableCell className="py-2">
                          <div className="w-16 h-12 bg-muted rounded overflow-hidden flex items-center justify-center">
                            <Image
                              src={part.imageSrc || "/placeholder.svg?height=48&width=64&text=part"}
                              alt={part.name}
                              width={64}
                              height={48}
                              className="object-cover"
                            />
                          </div>
                        </TableCell>
                        <TableCell className="py-2 sticky left-0 bg-background z-10 border-r">
                          <div className="text-xs">
                            <div className="font-medium">{part.name}</div>
                            <div className="text-muted-foreground">{part.partNumber}</div>
                            <div className="text-muted-foreground">{part.department}</div>
                          </div>
                        </TableCell>
                        <TableCell className="py-2">
                          <Badge variant="outline" className="text-xs font-mono">
                            {part.sku}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-2">
                          <Badge variant="outline" className="text-xs font-mono">
                            {part.materialCode}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-2">
                          <Badge variant="secondary" className="text-xs">
                            {part.category}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-2">
                          <div className="flex flex-col">
                            {part.location ? (
                              <Badge variant="outline" className="text-xs w-fit">
                                {part.location}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground italic text-xs">No location</span>
                            )}
                            <div className="text-[10px] text-muted-foreground mt-1 whitespace-nowrap">
                              {part.place || "-"}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="py-2">
                          <div className="space-y-1">
                            {part.linkedAssets && part.linkedAssets.length > 0 ? (
                              part.linkedAssets.slice(0, 2).map((asset, index) => (
                                <Badge key={index} variant="outline" className="text-xs mr-1">
                                  {asset.assetName}
                                </Badge>
                              ))
                            ) : (
                              <span className="text-xs text-muted-foreground">No assets linked</span>
                            )}
                            {/* `linkedAssets` is capped at 2 by the list endpoint; use the total count. */}
                            {(part.linkedAssetsCount ?? part.linkedAssets?.length ?? 0) > 2 && (
                              <Badge variant="outline" className="text-xs">
                                +{(part.linkedAssetsCount ?? part.linkedAssets?.length ?? 0) - 2} more
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="py-2">
                          <div className="flex items-center gap-2">
                            {stockStatus.icon}
                            {stockStatus.badge}
                          </div>
                        </TableCell>
                        <TableCell className="py-2">
                          <div className="text-xs">
                            <div className={`font-medium ${part.quantity <= part.minStockLevel ? 'text-red-600' : 'text-green-600'}`}>
                              {part.quantity}
                            </div>
                            <div className="text-muted-foreground">Min: {part.minStockLevel}</div>
                          </div>
                        </TableCell>
                        <TableCell className="py-2">
                          <div className="text-xs font-medium">S${part.unitPrice.toFixed(2)}</div>
                        </TableCell>
                        {showVendorColumns && (
                          <TableCell className="py-2">
                            <div className="text-xs font-medium">S${part.totalValue ? part.totalValue.toFixed(2) : (part.quantity * part.unitPrice).toFixed(2)}</div>
                          </TableCell>
                        )}
                        {showVendorColumns && (
                          <TableCell className="py-2">
                            <div className="text-xs">{part.supplier}</div>
                          </TableCell>
                        )}
                        {showVendorColumns && (
                          <TableCell className="py-2">
                            <div className="text-xs">
                              {part.purchaseOrderNumber ? (
                                <Badge variant="outline" className="text-xs font-mono">
                                  {part.purchaseOrderNumber}
                                </Badge>
                              ) : (
                                <span className="text-muted-foreground italic">-</span>
                              )}
                            </div>
                          </TableCell>
                        )}
                        {showVendorColumns && (
                          <TableCell className="py-2">
                            <div className="text-xs">
                              {part.vendorName ? (
                                <span className="font-medium">{part.vendorName}</span>
                              ) : (
                                <span className="text-muted-foreground italic">-</span>
                              )}
                            </div>
                          </TableCell>
                        )}
                        {showVendorColumns && (
                          <TableCell className="py-2">
                            <div className="text-xs">
                              {part.vendorContact ? (
                                <span className="text-muted-foreground">{part.vendorContact}</span>
                              ) : (
                                <span className="text-muted-foreground italic">-</span>
                              )}
                            </div>
                          </TableCell>
                        )}
                        {isAdmin && (
                          <TableCell className="py-2 sticky right-0 bg-background z-10 border-l">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button 
                                  variant="ghost" 
                                  className="h-8 w-8 p-0"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <span className="sr-only">Open menu</span>
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                <DropdownMenuItem onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleViewDetail(part);
                                }}>
                                  <Eye className="mr-2 h-4 w-4" />
                                  View Details
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleViewHistory(part);
                                }}>
                                  <History className="mr-2 h-4 w-4" />
                                  View History
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleEdit(part);
                                }}>
                                  <Edit className="mr-2 h-4 w-4" />
                                  Edit Part
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem 
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    handleDelete(part.id);
                                  }}
                                  className="text-red-600 focus:text-red-500 focus:bg-red-50"
                                >
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  Delete Part
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        )}
                      </TableRow>
                    )
                  })}
                </TableBody>
                </Table>
              </div>
              {filteredParts.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  No parts found matching your criteria
                </div>
              )}
            </div>
          </CardContent>
        </Card>
  )
})
