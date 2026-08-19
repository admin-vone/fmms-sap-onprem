import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Eye } from "lucide-react"
import type { FeedbackSectionProps } from "./types"

export function Section11({ formData, handleInputChange, handleCheckboxChange }: FeedbackSectionProps) {
  return (
          <Card className="glass-card"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Eye className="h-5 w-5" />
                Section 11: Visual / Display Features
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="bannerDisplay"
                    checked={formData.bannerDisplay}
                    onCheckedChange={(checked) => handleCheckboxChange('bannerDisplay', checked as boolean)}
                  />
                  <Label htmlFor="bannerDisplay" className="cursor-pointer">
                    Banner display for announcements?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="noticeBoard"
                    checked={formData.noticeBoard}
                    onCheckedChange={(checked) => handleCheckboxChange('noticeBoard', checked as boolean)}
                  />
                  <Label htmlFor="noticeBoard" className="cursor-pointer">
                    Notice board for announcements?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="graphsChartsKPIs"
                    checked={formData.graphsChartsKPIs}
                    onCheckedChange={(checked) => handleCheckboxChange('graphsChartsKPIs', checked as boolean)}
                  />
                  <Label htmlFor="graphsChartsKPIs" className="cursor-pointer">
                    Graphs & charts for KPIs?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="dashboardManagementOverview"
                    checked={formData.dashboardManagementOverview}
                    onCheckedChange={(checked) => handleCheckboxChange('dashboardManagementOverview', checked as boolean)}
                  />
                  <Label htmlFor="dashboardManagementOverview" className="cursor-pointer">
                    Dashboard for management overview?
                  </Label>
                </div>
              </div>

              {/* Other Comments for Section 11 */}
              <div className="space-y-2 pt-4">
                <Label htmlFor="section11OtherComments">Other Comments (Optional)</Label>
                <Textarea
                  id="section11OtherComments"
                  value={formData.section11OtherComments || ''}
                  onChange={(e) => handleInputChange('section11OtherComments', e.target.value)}
                  placeholder="Any other requirements or comments for Visual / Display Features..."
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>
  )
}
