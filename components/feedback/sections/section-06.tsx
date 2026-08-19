import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Shield } from "lucide-react"
import type { FeedbackSectionProps } from "./types"

export function Section6({ formData, handleInputChange, handleCheckboxChange }: FeedbackSectionProps) {
  return (
          <Card className="glass-card"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5" />
                Section 6: Safety & Compliance
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="safetyInspectionChecklists"
                    checked={formData.safetyInspectionChecklists}
                    onCheckedChange={(checked) => handleCheckboxChange('safetyInspectionChecklists', checked as boolean)}
                  />
                  <Label htmlFor="safetyInspectionChecklists" className="cursor-pointer">
                  Safety inspection scheduling?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="incidentReportingFollowUp"
                    checked={formData.incidentReportingFollowUp}
                    onCheckedChange={(checked) => handleCheckboxChange('incidentReportingFollowUp', checked as boolean)}
                  />
                  <Label htmlFor="incidentReportingFollowUp" className="cursor-pointer">
                  Checklists follow-up
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="complianceAuditLogs"
                    checked={formData.complianceAuditLogs}
                    onCheckedChange={(checked) => handleCheckboxChange('complianceAuditLogs', checked as boolean)}
                  />
                  <Label htmlFor="complianceAuditLogs" className="cursor-pointer">
                    Compliance audit logs?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="correctivePreventiveActions"
                    checked={formData.correctivePreventiveActions}
                    onCheckedChange={(checked) => handleCheckboxChange('correctivePreventiveActions', checked as boolean)}
                  />
                  <Label htmlFor="correctivePreventiveActions" className="cursor-pointer">
                    Corrective & preventive actions (CAPA)?
                  </Label>
                </div>
              </div>

              {/* Other Comments for Section 6 */}
              <div className="space-y-2 pt-4">
                <Label htmlFor="section6OtherComments">Other Comments (Optional)</Label>
                <Textarea
                  id="section6OtherComments"
                  value={formData.section6OtherComments || ''}
                  onChange={(e) => handleInputChange('section6OtherComments', e.target.value)}
                  placeholder="Any other requirements or comments for Safety & Compliance..."
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>
  )
}
