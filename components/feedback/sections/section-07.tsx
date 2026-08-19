import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Package } from "lucide-react"
import type { FeedbackSectionProps } from "./types"

export function Section7({ formData, handleInputChange, handleCheckboxChange }: FeedbackSectionProps) {
  return (
          <Card className="glass-card"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-5 w-5" />
                Section 7: Spare Parts & Inventory
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="sparePartMasterList"
                    checked={formData.sparePartMasterList}
                    onCheckedChange={(checked) => handleCheckboxChange('sparePartMasterList', checked as boolean)}
                  />
                  <Label htmlFor="sparePartMasterList" className="cursor-pointer">
                    Spare part master list?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="stockLevelsReorderAlerts"
                    checked={formData.stockLevelsReorderAlerts}
                    onCheckedChange={(checked) => handleCheckboxChange('stockLevelsReorderAlerts', checked as boolean)}
                  />
                  <Label htmlFor="stockLevelsReorderAlerts" className="cursor-pointer">
                  Stock levels web alerts?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="partsTransactionLogs"
                    checked={formData.partsTransactionLogs}
                    onCheckedChange={(checked) => handleCheckboxChange('partsTransactionLogs', checked as boolean)}
                  />
                  <Label htmlFor="partsTransactionLogs" className="cursor-pointer">
                    Parts transaction logs?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="supplierVendorTracking"
                    checked={formData.supplierVendorTracking}
                    onCheckedChange={(checked) => handleCheckboxChange('supplierVendorTracking', checked as boolean)}
                  />
                  <Label htmlFor="supplierVendorTracking" className="cursor-pointer">
                    Supplier/vendor tracking?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="barcodeQRCodeIntegration"
                    checked={formData.barcodeQRCodeIntegration}
                    onCheckedChange={(checked) => handleCheckboxChange('barcodeQRCodeIntegration', checked as boolean)}
                  />
                  <Label htmlFor="barcodeQRCodeIntegration" className="cursor-pointer">
                    Barcode / QR code integration?
                  </Label>
                </div>

                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="approximateNumberOfSpareItems">Approximate number of spare items</Label>
                  <Input
                    id="approximateNumberOfSpareItems"
                    value={formData.approximateNumberOfSpareItems || ''}
                    onChange={(e) => handleInputChange('approximateNumberOfSpareItems', e.target.value)}
                    placeholder="e.g., 500"
                  />
                </div>
              </div>

              {/* Other Comments for Section 7 */}
              <div className="space-y-2 pt-4">
                <Label htmlFor="section7OtherComments">Other Comments (Optional)</Label>
                <Textarea
                  id="section7OtherComments"
                  value={formData.section7OtherComments || ''}
                  onChange={(e) => handleInputChange('section7OtherComments', e.target.value)}
                  placeholder="Any other requirements or comments for Spare Parts & Inventory..."
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>
  )
}
