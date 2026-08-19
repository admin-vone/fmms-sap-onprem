import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { FileText } from "lucide-react"
import type { FeedbackSectionProps } from "./types"

export function Section16({ formData, handleInputChange, handleCheckboxChange }: FeedbackSectionProps) {
  return (
          <Card className="glass-card"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                Section 16: New Requirements
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <Label htmlFor="newRequirements">Any additional requirements or features you need (Optional)</Label>
                <Textarea
                  id="newRequirements"
                  value={formData.newRequirements || ''}
                  onChange={(e) => handleInputChange('newRequirements', e.target.value)}
                  placeholder="Please describe any additional features, customizations, or requirements that were not covered in the previous sections..."
                  rows={6}
                  className="resize-y"
                />
                <p className="text-xs text-muted-foreground">
                  Use this space to provide any other information that you think would be helpful for us to know.
                </p>
              </div>
            </CardContent>
          </Card>
  )
}
