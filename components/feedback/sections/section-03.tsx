import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { MessageSquare } from "lucide-react"
import type { FeedbackSectionProps } from "./types"

export function Section3({ formData, handleInputChange, handleCheckboxChange }: FeedbackSectionProps) {
  return (
          <Card className="glass-card"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5" />
                Section 3: Meeting & Communication
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="logMeetingMinutes"
                    checked={formData.logMeetingMinutes}
                    onCheckedChange={(checked) => handleCheckboxChange('logMeetingMinutes', checked as boolean)}
                  />
                  <Label htmlFor="logMeetingMinutes" className="cursor-pointer">
                    Log meeting minutes / notes?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="teamDiscussionThreads"
                    checked={formData.teamDiscussionThreads}
                    onCheckedChange={(checked) => handleCheckboxChange('teamDiscussionThreads', checked as boolean)}
                  />
                  <Label htmlFor="teamDiscussionThreads" className="cursor-pointer">
                    Team discussion threads?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="actionItemsAssignment"
                    checked={formData.actionItemsAssignment}
                    onCheckedChange={(checked) => handleCheckboxChange('actionItemsAssignment', checked as boolean)}
                  />
                  <Label htmlFor="actionItemsAssignment" className="cursor-pointer">
                    Action items assignment?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="alertsForMeetings"
                    checked={formData.alertsForMeetings}
                    onCheckedChange={(checked) => handleCheckboxChange('alertsForMeetings', checked as boolean)}
                  />
                  <Label htmlFor="alertsForMeetings" className="cursor-pointer">
                  Web alerts/notifications for meetings?
                  </Label>
                </div>
              </div>

              {/* Other Comments for Section 3 */}
              <div className="space-y-2 pt-4">
                <Label htmlFor="section3OtherComments">Other Comments (Optional)</Label>
                <Textarea
                  id="section3OtherComments"
                  value={formData.section3OtherComments || ''}
                  onChange={(e) => handleInputChange('section3OtherComments', e.target.value)}
                  placeholder="Any other requirements or comments for Meeting & Communication..."
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>
  )
}
