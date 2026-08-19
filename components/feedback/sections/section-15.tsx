import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Separator } from "@/components/ui/separator"
import { FileUp } from "lucide-react"
import type { FeedbackSectionProps } from "./types"

export function Section15({ formData, handleInputChange, handleCheckboxChange }: FeedbackSectionProps) {
  return (
          <Card className="glass-card"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileUp className="h-5 w-5" />
                Section 15: File Upload / Asset & Spare Parts Details
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {/* A. Asset Details */}
                <div className="space-y-3">
                  <h4 className="font-semibold text-sm">A. Asset Details</h4>
                  <div className="space-y-3 pl-4">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="maintainAssetList"
                        checked={formData.maintainAssetList}
                        onCheckedChange={(checked) => handleCheckboxChange('maintainAssetList', checked as boolean)}
                      />
                      <Label htmlFor="maintainAssetList" className="cursor-pointer">
                        Do you maintain an asset list?
                      </Label>
                    </div>

                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="canProvideAssetList"
                        checked={formData.canProvideAssetList}
                        onCheckedChange={(checked) => handleCheckboxChange('canProvideAssetList', checked as boolean)}
                      />
                      <Label htmlFor="canProvideAssetList" className="cursor-pointer">
                        Can you provide the asset list (Excel/CSV)?
                      </Label>
                    </div>
                  </div>
                </div>

                <Separator />

                {/* B. Spare Parts / Inventory Details */}
                <div className="space-y-3">
                  <h4 className="font-semibold text-sm">B. Spare Parts / Inventory Details</h4>
                  <div className="space-y-3 pl-4">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="maintainSparePartsList"
                        checked={formData.maintainSparePartsList}
                        onCheckedChange={(checked) => handleCheckboxChange('maintainSparePartsList', checked as boolean)}
                      />
                      <Label htmlFor="maintainSparePartsList" className="cursor-pointer">
                        Do you maintain a spare parts master list?
                      </Label>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="approximateSparePartsCount">Approximate number of spare parts</Label>
                      <Input
                        id="approximateSparePartsCount"
                        value={formData.approximateSparePartsCount || ''}
                        onChange={(e) => handleInputChange('approximateSparePartsCount', e.target.value)}
                        placeholder="e.g., 500"
                      />
                    </div>

                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="canProvideSparePartsList"
                        checked={formData.canProvideSparePartsList}
                        onCheckedChange={(checked) => handleCheckboxChange('canProvideSparePartsList', checked as boolean)}
                      />
                      <Label htmlFor="canProvideSparePartsList" className="cursor-pointer">
                        Can you provide the spare parts list (Excel/CSV)?
                      </Label>
                    </div>

                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="haveBarcodeQRInfo"
                        checked={formData.haveBarcodeQRInfo}
                        onCheckedChange={(checked) => handleCheckboxChange('haveBarcodeQRInfo', checked as boolean)}
                      />
                      <Label htmlFor="haveBarcodeQRInfo" className="cursor-pointer">
                        Do you have barcode or QR code information for parts?
                      </Label>
                    </div>
                  </div>
                </div>
              </div>

              {/* Other Comments for Section 15 */}
              <div className="space-y-2 pt-4">
                <Label htmlFor="section15OtherComments">Other Comments (Optional)</Label>
                <Textarea
                  id="section15OtherComments"
                  value={formData.section15OtherComments || ''}
                  onChange={(e) => handleInputChange('section15OtherComments', e.target.value)}
                  placeholder="Any other requirements or comments for File Upload / Asset & Spare Parts Details..."
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>
  )
}
