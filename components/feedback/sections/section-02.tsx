import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Clipboard } from "lucide-react"
import type { FeedbackSectionProps } from "./types"

export function Section2({ formData, handleInputChange, handleCheckboxChange }: FeedbackSectionProps) {
  return (
          <Card className="glass-card"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clipboard className="h-5 w-5" />
                Section 2: Daily Activities & Work Order/Ticket Management
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="logDailyMaintenanceTasks"
                    checked={formData.logDailyMaintenanceTasks}
                    onCheckedChange={(checked) => handleCheckboxChange('logDailyMaintenanceTasks', checked as boolean)}
                  />
                  <Label htmlFor="logDailyMaintenanceTasks" className="cursor-pointer">
                    Do you want to log daily maintenance tasks?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="workOrderCreationTracking"
                    checked={formData.workOrderCreationTracking}
                    onCheckedChange={(checked) => handleCheckboxChange('workOrderCreationTracking', checked as boolean)}
                  />
                  <Label htmlFor="workOrderCreationTracking" className="cursor-pointer">
                    Work order/Tickets creation & tracking?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="taskAssignmentToTechnicians"
                    checked={formData.taskAssignmentToTechnicians}
                    onCheckedChange={(checked) => handleCheckboxChange('taskAssignmentToTechnicians', checked as boolean)}
                  />
                  <Label htmlFor="taskAssignmentToTechnicians" className="cursor-pointer">
                    Task assignment to technicians?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="taskStatusUpdates"
                    checked={formData.taskStatusUpdates}
                    onCheckedChange={(checked) => handleCheckboxChange('taskStatusUpdates', checked as boolean)}
                  />
                  <Label htmlFor="taskStatusUpdates" className="cursor-pointer">
                    Task status updates (Pending/In Progress/Completed)?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="realTimeNotifications"
                    checked={formData.realTimeNotifications}
                    onCheckedChange={(checked) => handleCheckboxChange('realTimeNotifications', checked as boolean)}
                  />
                  <Label htmlFor="realTimeNotifications" className="cursor-pointer">
                  Critical web notifications for tasks?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="attachImagesVideos"
                    checked={formData.attachImagesVideos}
                    onCheckedChange={(checked) => handleCheckboxChange('attachImagesVideos', checked as boolean)}
                  />
                  <Label htmlFor="attachImagesVideos" className="cursor-pointer">
                    Attach images/videos to work orders?
                  </Label>
                </div>
              </div>

              {formData.attachImagesVideos && (
                <div className="grid gap-4 md:grid-cols-4 p-4 bg-muted rounded-lg">
                  <div className="space-y-2">
                    <Label htmlFor="avgImagesPerWorkOrder">Avg images per work order</Label>
                    <Input
                      id="avgImagesPerWorkOrder"
                      value={formData.avgImagesPerWorkOrder || ''}
                      onChange={(e) => handleInputChange('avgImagesPerWorkOrder', e.target.value)}
                      placeholder="e.g., 3"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="avgVideosPerWorkOrder">Avg videos per work order</Label>
                    <Input
                      id="avgVideosPerWorkOrder"
                      value={formData.avgVideosPerWorkOrder || ''}
                      onChange={(e) => handleInputChange('avgVideosPerWorkOrder', e.target.value)}
                      placeholder="e.g., 1"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="avgSizePerImage">Avg size per image (MB)</Label>
                    <Input
                      id="avgSizePerImage"
                      value={formData.avgSizePerImage || ''}
                      onChange={(e) => handleInputChange('avgSizePerImage', e.target.value)}
                      placeholder="e.g., 2"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="avgSizePerVideo">Avg size per video (MB/GB)</Label>
                    <Input
                      id="avgSizePerVideo"
                      value={formData.avgSizePerVideo || ''}
                      onChange={(e) => handleInputChange('avgSizePerVideo', e.target.value)}
                      placeholder="e.g., 10"
                    />
                  </div>
                </div>
              )}

              {/* Other Comments for Section 2 */}
              <div className="space-y-2 pt-4">
                <Label htmlFor="section2OtherComments">Other Comments (Optional)</Label>
                <Textarea
                  id="section2OtherComments"
                  value={formData.section2OtherComments || ''}
                  onChange={(e) => handleInputChange('section2OtherComments', e.target.value)}
                  placeholder="Any other requirements or comments for Daily Activities..."
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>
  )
}
