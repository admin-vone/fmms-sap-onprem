import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Trash2 } from "lucide-react"
import type { MaintenancePart } from "@/types/maintenance"
import type { ScheduleFormData } from "./types"

/** Asset-parts picker + selected-parts editor. Extracted verbatim from maintenance-schedule-form.tsx (P8). */
interface PartsSectionProps {
  formData: ScheduleFormData
  selectedAssetParts: any[]
  parts: MaintenancePart[]
  setParts: (parts: MaintenancePart[]) => void
  addPartFromAsset: (assetPart: any) => void
  updatePart: (index: number, updates: Partial<MaintenancePart>) => void
  removePart: (index: number) => void
}

export function PartsSection({ formData, selectedAssetParts, parts, setParts, addPartFromAsset, updatePart, removePart }: PartsSectionProps) {
  return (
    <>
          {formData.assetId && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold">Asset Parts (Optional)</h3>
                {selectedAssetParts.length > 0 ? (
                  <Badge variant="outline">{selectedAssetParts.length} parts available</Badge>
                ) : (
                  <Badge variant="secondary">Loading parts...</Badge>
                )}
              </div>
              
              {selectedAssetParts.length > 0 ? (
                <div className="bg-teal-50 border border-teal-200 rounded-md p-4">
                  <p className="text-sm text-teal-600 mb-3">Select parts from this asset that need maintenance (multi-select):</p>
                  <div className="grid grid-cols-1 gap-2 max-h-60 overflow-y-auto">
                    {selectedAssetParts.map((assetPart, index) => {
                      const isSelected = parts.some(p => p.assetPartId === (assetPart.id || `asset_part_${index}`))
                      const partId = assetPart.id || `asset_part_${index}`
                      
                      return (
                        <div key={index} className="flex items-center space-x-3 p-3 bg-card rounded border hover:bg-muted/40">
                          <Checkbox
                            id={`part-${partId}`}
                            checked={isSelected}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                addPartFromAsset(assetPart)
                              } else {
                                // Remove the part
                                setParts(parts.filter(p => p.assetPartId !== partId))
                              }
                            }}
                          />
                          <div className="flex-1">
                            <label 
                              htmlFor={`part-${partId}`}
                              className="font-medium cursor-pointer"
                            >
                              {assetPart.name || assetPart.partName || assetPart.description || 'Unnamed Part'}
                            </label>
                            {(assetPart.sku || assetPart.partNumber || assetPart.materialCode) && (
                              <span className="text-xs text-muted-foreground ml-2 block">
                                SKU: {assetPart.sku || assetPart.partNumber || assetPart.materialCode}
                              </span>
                            )}
                            {assetPart.description && assetPart.description !== (assetPart.name || assetPart.partName) && (
                              <p className="text-xs text-muted-foreground mt-1">{assetPart.description}</p>
                            )}
                          </div>
                          {isSelected && (
                            <Badge variant="secondary" className="text-xs">Selected</Badge>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <div className="bg-muted/40 border border-border rounded-md p-4 text-center">
                  <p className="text-sm text-muted-foreground">No parts available for this asset</p>
                  <p className="text-xs text-muted-foreground mt-1">This asset doesn't have any parts defined in its Bill of Materials (BOM)</p>
                </div>
              )}
            </div>
          )}

          {/* Selected Parts Section */}
          {parts.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold">Selected Parts for Maintenance</h3>
                <Badge variant="outline">{parts.length} parts selected</Badge>
              </div>

              {parts.map((part, partIndex) => (
                <Card key={part.id} className="border-l-2 border-l-primary">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div className="flex flex-col">
                        <CardTitle className="text-base">{part.partName || `Part ${partIndex + 1}`}</CardTitle>
                        <div className="flex items-center space-x-4 text-sm text-muted-foreground mt-1">
                          <span>SKU: {part.partSku || 'N/A'}</span>
                          <span>Est. Time: {part.estimatedTime}min</span>
                          {part.requiresReplacement && (
                            <Badge variant="secondary" className="text-xs">Replacement Required</Badge>
                          )}
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removePart(partIndex)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Estimated Time (min)</Label>
                        <Input
                          type="number"
                          value={part.estimatedTime === 30 ? '' : part.estimatedTime?.toString() || ''}
                          onChange={(e) => {
                            const value = e.target.value === '' ? 30 : parseInt(e.target.value) || 30;
                            updatePart(partIndex, { estimatedTime: value });
                          }}
                          onBlur={(e) => {
                            if (e.target.value === '') {
                              updatePart(partIndex, { estimatedTime: 30 });
                            }
                          }}
                          placeholder="30"
                          min="1"
                        />
                      </div>
                      
                      <div className="flex items-center space-x-2 pt-6">
                        <input
                          type="checkbox"
                          id={`replacement-${partIndex}`}
                          checked={part.requiresReplacement}
                          onChange={(e) => updatePart(partIndex, { requiresReplacement: e.target.checked })}
                        />
                        <Label htmlFor={`replacement-${partIndex}`}>Requires Replacement</Label>
                      </div>
                    </div>

                    {part.requiresReplacement && (
                      <div className="space-y-2">
                        <Label>Replacement Frequency (cycles)</Label>
                        <Input
                          type="number"
                          value={(part.replacementFrequency === 1 || part.replacementFrequency === undefined) ? '' : part.replacementFrequency?.toString() || ''}
                          onChange={(e) => {
                            const value = e.target.value === '' ? 1 : parseInt(e.target.value) || 1;
                            updatePart(partIndex, { replacementFrequency: value });
                          }}
                          onBlur={(e) => {
                            if (e.target.value === '') {
                              updatePart(partIndex, { replacementFrequency: 1 });
                            }
                          }}
                          placeholder="1"
                          min="1"
                          className="w-32"
                        />
                      </div>
                    )}

                    <div className="space-y-2">
                      <Label>Special Instructions</Label>
                      <Textarea
                        value={part.instructions || ""}
                        onChange={(e) => updatePart(partIndex, { instructions: e.target.value })}
                        placeholder="Any special instructions for handling this part..."
                        rows={2}
                      />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
    </>
  )
}
