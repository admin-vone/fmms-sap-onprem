import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { BarChart3 } from "lucide-react"
import type { FeedbackSectionProps } from "./types"

export function Section9({ formData, handleInputChange, handleCheckboxChange }: FeedbackSectionProps) {
  return (
          <Card className="glass-card"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5" />
                Section 9: Reporting & Analytics
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="downtimeAnalysis"
                    checked={formData.downtimeAnalysis}
                    onCheckedChange={(checked) => handleCheckboxChange('downtimeAnalysis', checked as boolean)}
                  />
                  <Label htmlFor="downtimeAnalysis" className="cursor-pointer">
                    Downtime analysis?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="breakdownHistory"
                    checked={formData.breakdownHistory}
                    onCheckedChange={(checked) => handleCheckboxChange('breakdownHistory', checked as boolean)}
                  />
                  <Label htmlFor="breakdownHistory" className="cursor-pointer">
                    Breakdown history?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="costTracking"
                    checked={formData.costTracking}
                    onCheckedChange={(checked) => handleCheckboxChange('costTracking', checked as boolean)}
                  />
                  <Label htmlFor="costTracking" className="cursor-pointer">
                    Cost tracking (maintenance, parts, labor)?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="technicianPerformanceReports"
                    checked={formData.technicianPerformanceReports}
                    onCheckedChange={(checked) => handleCheckboxChange('technicianPerformanceReports', checked as boolean)}
                  />
                  <Label htmlFor="technicianPerformanceReports" className="cursor-pointer">
                    Technician performance reports?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="sparePartUsageReports"
                    checked={formData.sparePartUsageReports}
                    onCheckedChange={(checked) => handleCheckboxChange('sparePartUsageReports', checked as boolean)}
                  />
                  <Label htmlFor="sparePartUsageReports" className="cursor-pointer">
                    Spare part usage reports?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="customDashboardsKPIs"
                    checked={formData.customDashboardsKPIs}
                    onCheckedChange={(checked) => handleCheckboxChange('customDashboardsKPIs', checked as boolean)}
                  />
                  <Label htmlFor="customDashboardsKPIs" className="cursor-pointer">
                    Custom dashboards & KPIs?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="exportReports"
                    checked={formData.exportReports}
                    onCheckedChange={(checked) => handleCheckboxChange('exportReports', checked as boolean)}
                  />
                  <Label htmlFor="exportReports" className="cursor-pointer">
                    Export reports to Excel/PDF?
                  </Label>
                </div>
              </div>

              {/* Other Comments for Section 9 */}
              <div className="space-y-2 pt-4">
                <Label htmlFor="section9OtherComments">Other Comments (Optional)</Label>
                <Textarea
                  id="section9OtherComments"
                  value={formData.section9OtherComments || ''}
                  onChange={(e) => handleInputChange('section9OtherComments', e.target.value)}
                  placeholder="Any other requirements or comments for Reporting & Analytics..."
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>
  )
}
