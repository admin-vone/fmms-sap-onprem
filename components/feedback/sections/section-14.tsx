import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Rocket } from "lucide-react"
import type { FeedbackSectionProps } from "./types"

export function Section14({ formData, handleInputChange, handleCheckboxChange }: FeedbackSectionProps) {
  return (
          <Card className="glass-card"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Rocket className="h-5 w-5" />
                Section 14: Deployment Preference & Go-Live
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <Label className="text-base font-semibold">Deployment type</Label>
                <div className="grid gap-3">
                  {[
                    { value: 'ownCloud', label: 'Own Cloud Hosting & Storage' },
                    { value: 'provideCloud', label: 'Provide Cloud Hosting & Storage setup' },
                    // { value: 'fmmsSoftware', label: 'FMMS Software One-Time License + Setup' },
                    // { value: 'amcCloud', label: 'AMC + Cloud management' },
                    // { value: 'subscription', label: 'FMMS user and asset-based subscription' }
                  ].map(option => (
                    <div key={option.value} className="flex items-center space-x-2">
                      <Checkbox
                        id={`deployment-${option.value}`}
                        checked={formData.deploymentType?.includes(option.value) || false}
                        onCheckedChange={(checked) => {
                          const currentTypes = formData.deploymentType || []
                          if (checked) {
                            handleInputChange('deploymentType', [...currentTypes, option.value])
                          } else {
                            handleInputChange('deploymentType', currentTypes.filter(t => t !== option.value))
                          }
                        }}
                      />
                      <Label htmlFor={`deployment-${option.value}`} className="cursor-pointer font-normal">
                        {option.label}
                      </Label>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="expectedGoLiveDate">Expected go-live date</Label>
                <Input
                  id="expectedGoLiveDate"
                  type="date"
                  value={formData.expectedGoLiveDate || ''}
                  onChange={(e) => handleInputChange('expectedGoLiveDate', e.target.value)}
                />
              </div>

              {/* Other Comments for Section 14 */}
              <div className="space-y-2 pt-4">
                <Label htmlFor="section14OtherComments">Other Comments (Optional)</Label>
                <Textarea
                  id="section14OtherComments"
                  value={formData.section14OtherComments || ''}
                  onChange={(e) => handleInputChange('section14OtherComments', e.target.value)}
                  placeholder="Any other requirements or comments for Deployment Preference & Go-Live..."
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>
  )
}
