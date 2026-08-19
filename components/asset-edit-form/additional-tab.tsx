import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Plus, X, Upload } from "lucide-react"
import type { AssetEditFormData, AssetEditFieldChange } from "./types"

interface AdditionalTabProps {
  formData: AssetEditFormData
  handleInputChange: AssetEditFieldChange
  addLink: () => void
  removeLink: (index: number) => void
  updateLink: (index: number, field: string, value: any) => void
}

export function AdditionalTab({
  formData,
  handleInputChange,
  addLink,
  removeLink,
  updateLink,
}: AdditionalTabProps) {
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Additional Details</CardTitle>
          <CardDescription>Dates and other important information</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="purchaseDate">Purchase Date</Label>
              <Input
                id="purchaseDate"
                type="date"
                value={formData.purchaseDate}
                onChange={(e) => handleInputChange('purchaseDate', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="commissioningDate">Commissioning Date</Label>
              <Input
                id="commissioningDate"
                type="date"
                value={formData.commissioningDate}
                onChange={(e) => handleInputChange('commissioningDate', e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="warrantyStart">Warranty Start</Label>
              <Input
                id="warrantyStart"
                type="date"
                value={formData.warrantyStart}
                onChange={(e) => handleInputChange('warrantyStart', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="endOfWarranty">Warranty End</Label>
              <Input
                id="endOfWarranty"
                type="date"
                value={formData.endOfWarranty}
                onChange={(e) => handleInputChange('endOfWarranty', e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="lastEnquiryDate">Last Enquiry Date</Label>
              <Input
                id="lastEnquiryDate"
                type="date"
                value={formData.lastEnquiryDate}
                onChange={(e) => handleInputChange('lastEnquiryDate', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="lastEnquiryBy">Last Enquiry By</Label>
              <Input
                id="lastEnquiryBy"
                value={formData.lastEnquiryBy}
                onChange={(e) => handleInputChange('lastEnquiryBy', e.target.value)}
                placeholder="Enter person who made last enquiry"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="shelfLifeInMonth">Shelf Life (Months)</Label>
              <Input
                id="shelfLifeInMonth"
                type="number"
                value={formData.shelfLifeInMonth === 0 ? '' : formData.shelfLifeInMonth?.toString() || ''}
                onChange={(e) => {
                  const value = e.target.value === '' ? 0 : parseInt(e.target.value) || 0;
                  handleInputChange('shelfLifeInMonth', value);
                }}
                onBlur={(e) => {
                  if (e.target.value === '') {
                    handleInputChange('shelfLifeInMonth', 0);
                  }
                }}
                placeholder="0"
                min="0"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="allocatedOn">Allocated On</Label>
              <Input
                id="allocatedOn"
                type="date"
                value={formData.allocatedOn}
                onChange={(e) => handleInputChange('allocatedOn', e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="allocated">Allocated To</Label>
            <Input
              id="allocated"
              value={formData.allocated}
              onChange={(e) => handleInputChange('allocated', e.target.value)}
              placeholder="Enter person or department"
            />
          </div>
        </CardContent>
      </Card>

      {/* Links/Files Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>Files & Links</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addLink}
              className="flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              Add Link
            </Button>
          </CardTitle>
          <CardDescription>
            Add links to documents, manuals, specifications, or other relevant files
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {formData.links.length === 0 ? (
            <div className="text-center py-6 text-muted-foreground">
              <Upload className="h-8 w-8 mx-auto mb-2 opacity-50" />
              <p>No links added yet</p>
              <p className="text-sm">Click "Add Link" to add file references</p>
            </div>
          ) : (
            <div className="space-y-4">
              {formData.links.map((link, index) => (
                <div key={link.id} className="border rounded-lg p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-medium">Link {index + 1}</h4>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => removeLink(index)}
                      className="text-destructive hover:text-destructive"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor={`link-name-${index}`}>Link Name *</Label>
                      <Input
                        id={`link-name-${index}`}
                        value={link.name}
                        onChange={(e) => updateLink(index, 'name', e.target.value)}
                        placeholder="e.g., User Manual"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`link-type-${index}`}>Type</Label>
                      <Select
                        value={link.type}
                        onValueChange={(value) => updateLink(index, 'type', value)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="document">Document</SelectItem>
                          <SelectItem value="manual">Manual</SelectItem>
                          <SelectItem value="specification">Specification</SelectItem>
                          <SelectItem value="image">Image</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor={`link-url-${index}`}>URL *</Label>
                    <Input
                      id={`link-url-${index}`}
                      type="url"
                      value={link.url}
                      onChange={(e) => updateLink(index, 'url', e.target.value)}
                      placeholder="https://example.com/document.pdf"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor={`link-description-${index}`}>Description</Label>
                    <Textarea
                      id={`link-description-${index}`}
                      value={link.description || ''}
                      onChange={(e) => updateLink(index, 'description', e.target.value)}
                      placeholder="Brief description of the file or link"
                      rows={2}
                    />
                  </div>

                  {/* Preview/Test Link */}
                  {link.url && (
                    <div className="flex items-center gap-2 pt-2 border-t">
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-primary hover:underline flex items-center gap-1"
                      >
                        <Upload className="h-3 w-3" />
                        Open Link
                      </a>
                      <Badge variant="outline" className="text-xs">
                        {link.type}
                      </Badge>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </>
  )
}
