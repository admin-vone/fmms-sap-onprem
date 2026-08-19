import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Users } from "lucide-react"
import type { FeedbackSectionProps } from "./types"

export function Section8({ formData, handleInputChange, handleCheckboxChange }: FeedbackSectionProps) {
  return (
          <Card className="glass-card"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Section 8: Employee / Staff Management
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="employeeShiftsRoster"
                    checked={formData.employeeShiftsRoster}
                    onCheckedChange={(checked) => handleCheckboxChange('employeeShiftsRoster', checked as boolean)}
                  />
                  <Label htmlFor="employeeShiftsRoster" className="cursor-pointer">
                    Employee shifts & roster management?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="technicianAssignmentPerformance"
                    checked={formData.technicianAssignmentPerformance}
                    onCheckedChange={(checked) => handleCheckboxChange('technicianAssignmentPerformance', checked as boolean)}
                  />
                  <Label htmlFor="technicianAssignmentPerformance" className="cursor-pointer">
                    Technician assignment & performance tracking?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="userRolesPermissions"
                    checked={formData.userRolesPermissions}
                    onCheckedChange={(checked) => handleCheckboxChange('userRolesPermissions', checked as boolean)}
                  />
                  <Label htmlFor="userRolesPermissions" className="cursor-pointer">
                    User roles & permissions?
                  </Label>
                </div>
              </div>

              {/* Other Comments for Section 8 */}
              <div className="space-y-2 pt-4">
                <Label htmlFor="section8OtherComments">Other Comments (Optional)</Label>
                <Textarea
                  id="section8OtherComments"
                  value={formData.section8OtherComments || ''}
                  onChange={(e) => handleInputChange('section8OtherComments', e.target.value)}
                  placeholder="Any other requirements or comments for Employee / Staff Management..."
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>
  )
}
