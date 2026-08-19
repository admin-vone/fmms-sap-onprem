import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { History } from "lucide-react"
import type { FeedbackSectionProps } from "./types"

export function Section12({ formData, handleInputChange, handleCheckboxChange }: FeedbackSectionProps) {
  return (
          <Card className="glass-card"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="h-5 w-5" />
                Section 12: Historical Data & Audit
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="assetMaintenanceHistory"
                    checked={formData.assetMaintenanceHistory}
                    onCheckedChange={(checked) => handleCheckboxChange('assetMaintenanceHistory', checked as boolean)}
                  />
                  <Label htmlFor="assetMaintenanceHistory" className="cursor-pointer">
                    Asset maintenance history?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="workOrderLogsHistory"
                    checked={formData.workOrderLogsHistory}
                    onCheckedChange={(checked) => handleCheckboxChange('workOrderLogsHistory', checked as boolean)}
                  />
                  <Label htmlFor="workOrderLogsHistory" className="cursor-pointer">
                    Work order logs & completion history?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="pmCompletionHistory"
                    checked={formData.pmCompletionHistory}
                    onCheckedChange={(checked) => handleCheckboxChange('pmCompletionHistory', checked as boolean)}
                  />
                  <Label htmlFor="pmCompletionHistory" className="cursor-pointer">
                    PM completion history?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="partsTransactionHistory"
                    checked={formData.partsTransactionHistory}
                    onCheckedChange={(checked) => handleCheckboxChange('partsTransactionHistory', checked as boolean)}
                  />
                  <Label htmlFor="partsTransactionHistory" className="cursor-pointer">
                    Parts transaction history?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="auditLogsCompliance"
                    checked={formData.auditLogsCompliance}
                    onCheckedChange={(checked) => handleCheckboxChange('auditLogsCompliance', checked as boolean)}
                  />
                  <Label htmlFor="auditLogsCompliance" className="cursor-pointer">
                    Audit logs for compliance?
                  </Label>
                </div>
              </div>

              {/* Other Comments for Section 12 */}
              <div className="space-y-2 pt-4">
                <Label htmlFor="section12OtherComments">Other Comments (Optional)</Label>
                <Textarea
                  id="section12OtherComments"
                  value={formData.section12OtherComments || ''}
                  onChange={(e) => handleInputChange('section12OtherComments', e.target.value)}
                  placeholder="Any other requirements or comments for Historical Data & Audit..."
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>
  )
}
