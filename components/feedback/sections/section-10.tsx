import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Bell } from "lucide-react"
import type { FeedbackSectionProps } from "./types"

export function Section10({ formData, handleInputChange, handleCheckboxChange }: FeedbackSectionProps) {
  return (
          <Card className="glass-card"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bell className="h-5 w-5" />
                Section 10: Notifications & Alerts
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="workOrderStatusUpdates"
                    checked={formData.workOrderStatusUpdates}
                    onCheckedChange={(checked) => handleCheckboxChange('workOrderStatusUpdates', checked as boolean)}
                  />
                  <Label htmlFor="workOrderStatusUpdates" className="cursor-pointer">
                    Work order status updates?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="pmReminders"
                    checked={formData.pmReminders}
                    onCheckedChange={(checked) => handleCheckboxChange('pmReminders', checked as boolean)}
                  />
                  <Label htmlFor="pmReminders" className="cursor-pointer">
                    PM reminders?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="safetyInspectionAlerts"
                    checked={formData.safetyInspectionAlerts}
                    onCheckedChange={(checked) => handleCheckboxChange('safetyInspectionAlerts', checked as boolean)}
                  />
                  <Label htmlFor="safetyInspectionAlerts" className="cursor-pointer">
                    Safety inspection alerts?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="stockReorderAlerts"
                    checked={formData.stockReorderAlerts}
                    onCheckedChange={(checked) => handleCheckboxChange('stockReorderAlerts', checked as boolean)}
                  />
                  <Label htmlFor="stockReorderAlerts" className="cursor-pointer">
                    Stock/reorder alerts?
                  </Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="pushNotifications"
                    checked={formData.pushNotifications}
                    onCheckedChange={(checked) => handleCheckboxChange('pushNotifications', checked as boolean)}
                  />
                  <Label htmlFor="pushNotifications" className="cursor-pointer">
                    Push notifications (Email / WhatsApp / SMS)?
                  </Label>
                </div>

                {formData.pushNotifications && (
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="pushNotificationsType">Push notification type</Label>
                    <Input
                      id="pushNotificationsType"
                      value={formData.pushNotificationsType || ''}
                      onChange={(e) => handleInputChange('pushNotificationsType', e.target.value)}
                      placeholder="e.g., Email, WhatsApp, SMS"
                    />
                  </div>
                )}

                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="approximateNotificationsPerDay">Approximate notifications per user per day</Label>
                  <Input
                    id="approximateNotificationsPerDay"
                    value={formData.approximateNotificationsPerDay || ''}
                    onChange={(e) => handleInputChange('approximateNotificationsPerDay', e.target.value)}
                    placeholder="e.g., 10"
                  />
                </div>
              </div>

              {/* Other Comments for Section 10 */}
              <div className="space-y-2 pt-4">
                <Label htmlFor="section10OtherComments">Other Comments (Optional)</Label>
                <Textarea
                  id="section10OtherComments"
                  value={formData.section10OtherComments || ''}
                  onChange={(e) => handleInputChange('section10OtherComments', e.target.value)}
                  placeholder="Any other requirements or comments for Notifications & Alerts..."
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>
  )
}
