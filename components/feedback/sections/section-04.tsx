import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Package } from "lucide-react"
import type { FeedbackSectionProps } from "./types"

export function Section4({ formData, handleInputChange, handleCheckboxChange }: FeedbackSectionProps) {
  return (
          <Card className="glass-card"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-5 w-5" />
                Section 4: Asset Management
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="maintainAssetRegister"
                    checked={formData.maintainAssetRegister}
                    onCheckedChange={(checked) => handleCheckboxChange('maintainAssetRegister', checked as boolean)}
                  />
                  <Label htmlFor="maintainAssetRegister" className="cursor-pointer">
                    Maintain asset register?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="assetLocationTracking"
                    checked={formData.assetLocationTracking}
                    onCheckedChange={(checked) => handleCheckboxChange('assetLocationTracking', checked as boolean)}
                  />
                  <Label htmlFor="assetLocationTracking" className="cursor-pointer">
                    Asset location tracking (building/floor/zone)?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="assetHistoryLogs"
                    checked={formData.assetHistoryLogs}
                    onCheckedChange={(checked) => handleCheckboxChange('assetHistoryLogs', checked as boolean)}
                  />
                  <Label htmlFor="assetHistoryLogs" className="cursor-pointer">
                    Asset history & maintenance logs?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="assetLifecycleTracking"
                    checked={formData.assetLifecycleTracking}
                    onCheckedChange={(checked) => handleCheckboxChange('assetLifecycleTracking', checked as boolean)}
                  />
                  <Label htmlFor="assetLifecycleTracking" className="cursor-pointer">
                    Asset lifecycle tracking?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="assetCategorization"
                    checked={formData.assetCategorization}
                    onCheckedChange={(checked) => handleCheckboxChange('assetCategorization', checked as boolean)}
                  />
                  <Label htmlFor="assetCategorization" className="cursor-pointer">
                    Asset categorization?
                  </Label>
                </div>

                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="approximateNumberOfAssets">Approximate number of assets</Label>
                  <Input
                    id="approximateNumberOfAssets"
                    value={formData.approximateNumberOfAssets || ''}
                    onChange={(e) => handleInputChange('approximateNumberOfAssets', e.target.value)}
                    placeholder="e.g., 150"
                  />
                </div>
              </div>

              {/* Other Comments for Section 4 */}
              <div className="space-y-2 pt-4">
                <Label htmlFor="section4OtherComments">Other Comments (Optional)</Label>
                <Textarea
                  id="section4OtherComments"
                  value={formData.section4OtherComments || ''}
                  onChange={(e) => handleInputChange('section4OtherComments', e.target.value)}
                  placeholder="Any other requirements or comments for Asset Management..."
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>
  )
}
