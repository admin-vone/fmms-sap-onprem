import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Building2 } from "lucide-react"
import type { CompanyInfoSectionProps } from "./types"

export function Section1({ formData, handleInputChange, handleCheckboxChange, handleIndustryTypeChange }: CompanyInfoSectionProps) {
  return (
          <Card className="glass-card"
          >
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-5 w-5" />
                Section 1: Company & User Information
              </CardTitle>
              <CardDescription>Basic company details and contact information</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="companyName">Company Name *</Label>
                  <Input
                    id="companyName"
                    value={formData.companyName || ''}
                    onChange={(e) => handleInputChange('companyName', e.target.value)}
                    placeholder="Enter company name"
                  />
                </div>

                <div className="space-y-2">
                  <Label>Industry Type *</Label>
                  <div className="flex flex-wrap gap-4">
                    {['Manufacturing', 'Facility', 'Warehouse', 'Hospital'].map(type => (
                      <div key={type} className="flex items-center space-x-2">
                        <Checkbox
                          id={`industry-${type}`}
                          checked={formData.industryType?.includes(type)}
                          onCheckedChange={(checked) => handleIndustryTypeChange(type, checked as boolean)}
                        />
                        <Label htmlFor={`industry-${type}`} className="cursor-pointer">
                          {type}
                        </Label>
                      </div>
                    ))}
                  </div>
                  <Input
                    placeholder="Other (please specify)"
                    value={formData.industryTypeOther || ''}
                    onChange={(e) => handleInputChange('industryTypeOther', e.target.value)}
                    className="mt-2"
                  />
                </div>

                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="address">Address / Location *</Label>
                  <Input
                    id="address"
                    value={formData.address || ''}
                    onChange={(e) => handleInputChange('address', e.target.value)}
                    placeholder="Enter full address"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="contactPersonName">Contact Person Name *</Label>
                  <Input
                    id="contactPersonName"
                    value={formData.contactPersonName || ''}
                    onChange={(e) => handleInputChange('contactPersonName', e.target.value)}
                    placeholder="Enter contact person name"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="designation">Designation / Department *</Label>
                  <Input
                    id="designation"
                    value={formData.designation || ''}
                    onChange={(e) => handleInputChange('designation', e.target.value)}
                    placeholder="Enter designation"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="emailId">Email ID *</Label>
                  <Input
                    id="emailId"
                    type="email"
                    value={formData.emailId || ''}
                    onChange={(e) => handleInputChange('emailId', e.target.value)}
                    placeholder="Enter email address"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="phoneNumber">Phone Number *</Label>
                  <Input
                    id="phoneNumber"
                    value={formData.phoneNumber || ''}
                    onChange={(e) => handleInputChange('phoneNumber', e.target.value)}
                    placeholder="Enter phone number"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="numberOfEmployees">Number of employee access:</Label>
                  <Input
                    id="numberOfEmployees"
                    value={formData.numberOfEmployees || ''}
                    onChange={(e) => handleInputChange('numberOfEmployees', e.target.value)}
                    placeholder="e.g., 50"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="numberOfFMMSUsers">Number of FMMS users</Label>
                  <Input
                    id="numberOfFMMSUsers"
                    value={formData.numberOfFMMSUsers || ''}
                    onChange={(e) => handleInputChange('numberOfFMMSUsers', e.target.value)}
                    placeholder="e.g., 20"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="peakConcurrentUsers">Peak concurrent users</Label>
                  <Input
                    id="peakConcurrentUsers"
                    value={formData.peakConcurrentUsers || ''}
                    onChange={(e) => handleInputChange('peakConcurrentUsers', e.target.value)}
                    placeholder="e.g., 10"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
  )
}
