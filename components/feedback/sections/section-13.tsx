import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Cloud } from "lucide-react"
import type { FeedbackSectionProps } from "./types"

export function Section13({ formData, handleInputChange, handleCheckboxChange }: FeedbackSectionProps) {
  return (
          <Card className="glass-card"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Cloud className="h-5 w-5" />
                Section 13: Cloud Deployment Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="usersUploadingDaily">Number of users uploading daily</Label>
                  <Input
                    id="usersUploadingDaily"
                    value={formData.usersUploadingDaily || ''}
                    onChange={(e) => handleInputChange('usersUploadingDaily', e.target.value)}
                    placeholder="e.g., 20"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="retentionPeriod">Retention period for attachments (months/years)</Label>
                  <Input
                    id="retentionPeriod"
                    value={formData.retentionPeriod || ''}
                    onChange={(e) => handleInputChange('retentionPeriod', e.target.value)}
                    placeholder="e.g., 24 months"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="dailyBandwidthPerUser">Daily bandwidth per user (MB)</Label>
                  <Input
                    id="dailyBandwidthPerUser"
                    value={formData.dailyBandwidthPerUser || ''}
                    onChange={(e) => handleInputChange('dailyBandwidthPerUser', e.target.value)}
                    placeholder="e.g., 100"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="peakConcurrentUploads">Peak concurrent uploads/downloads</Label>
                  <Input
                    id="peakConcurrentUploads"
                    value={formData.peakConcurrentUploads || ''}
                    onChange={(e) => handleInputChange('peakConcurrentUploads', e.target.value)}
                    placeholder="e.g., 5"
                  />
                </div>

                <div className="space-y-2">
                  <Label>Backup frequency</Label>
                  <div className="flex gap-4">
                    {['Daily', 'Weekly', 'Monthly'].map(freq => (
                      <div key={freq} className="flex items-center space-x-2">
                        <Checkbox
                          id={`backup-${freq.toLowerCase()}`}
                          checked={formData.backupFrequency === freq}
                          onCheckedChange={(checked) => {
                            if (checked) handleInputChange('backupFrequency', freq)
                          }}
                        />
                        <Label htmlFor={`backup-${freq.toLowerCase()}`} className="cursor-pointer">
                          {freq}
                        </Label>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="backupRetentionPeriod">Backup retention period (months/years)</Label>
                  <Input
                    id="backupRetentionPeriod"
                    value={formData.backupRetentionPeriod || ''}
                    onChange={(e) => handleInputChange('backupRetentionPeriod', e.target.value)}
                    placeholder="e.g., 12 months"
                  />
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="disasterRecoveryRequired"
                    checked={formData.disasterRecoveryRequired}
                    onCheckedChange={(checked) => handleCheckboxChange('disasterRecoveryRequired', checked as boolean)}
                  />
                  <Label htmlFor="disasterRecoveryRequired" className="cursor-pointer">
                    Disaster recovery required?
                  </Label>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="expectedAnnualGrowth">Expected annual growth in users/assets (%)</Label>
                  <Input
                    id="expectedAnnualGrowth"
                    value={formData.expectedAnnualGrowth || ''}
                    onChange={(e) => handleInputChange('expectedAnnualGrowth', e.target.value)}
                    placeholder="e.g., 15%"
                  />
                </div>
              </div>

              {/* Other Comments for Section 13 */}
              <div className="space-y-2 pt-4">
                <Label htmlFor="section13OtherComments">Other Comments (Optional)</Label>
                <Textarea
                  id="section13OtherComments"
                  value={formData.section13OtherComments || ''}
                  onChange={(e) => handleInputChange('section13OtherComments', e.target.value)}
                  placeholder="Any other requirements or comments for Cloud Deployment Details..."
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>
  )
}
