import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Wrench } from "lucide-react"
import type { FeedbackSectionProps } from "./types"

export function Section5({ formData, handleInputChange, handleCheckboxChange }: FeedbackSectionProps) {
  return (
          <Card className="glass-card"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wrench className="h-5 w-5" />
                Section 5: Preventive Maintenance (PM)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="pmScheduling"
                    checked={formData.pmScheduling}
                    onCheckedChange={(checked) => handleCheckboxChange('pmScheduling', checked as boolean)}
                  />
                  <Label htmlFor="pmScheduling" className="cursor-pointer">
                    PM scheduling?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="autoRemindersForPM"
                    checked={formData.autoRemindersForPM}
                    onCheckedChange={(checked) => handleCheckboxChange('autoRemindersForPM', checked as boolean)}
                  />
                  <Label htmlFor="autoRemindersForPM" className="cursor-pointer">
                  Auto web reminders & alerts for PM tasks?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="pmChecklistsTemplates"
                    checked={formData.pmChecklistsTemplates}
                    onCheckedChange={(checked) => handleCheckboxChange('pmChecklistsTemplates', checked as boolean)}
                  />
                  <Label htmlFor="pmChecklistsTemplates" className="cursor-pointer">
                    PM checklists & templates?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="pmReportsCompliance"
                    checked={formData.pmReportsCompliance}
                    onCheckedChange={(checked) => handleCheckboxChange('pmReportsCompliance', checked as boolean)}
                  />
                  <Label htmlFor="pmReportsCompliance" className="cursor-pointer">
                    PM reports & compliance tracking?
                  </Label>
                </div>

                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="numberOfPMTasksPerMonth">Number of PM tasks per month</Label>
                  <Input
                    id="numberOfPMTasksPerMonth"
                    value={formData.numberOfPMTasksPerMonth || ''}
                    onChange={(e) => handleInputChange('numberOfPMTasksPerMonth', e.target.value)}
                    placeholder="e.g., 25"
                  />
                </div>
              </div>

              {/* Other Comments for Section 5 */}
              <div className="space-y-2 pt-4">
                <Label htmlFor="section5OtherComments">Other Comments (Optional)</Label>
                <Textarea
                  id="section5OtherComments"
                  value={formData.section5OtherComments || ''}
                  onChange={(e) => handleInputChange('section5OtherComments', e.target.value)}
                  placeholder="Any other requirements or comments for Preventive Maintenance..."
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>
  )
}
