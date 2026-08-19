import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { AssetEditFormData, AssetEditFieldChange } from "./types"

interface TechnicalTabProps {
  formData: AssetEditFormData
  handleInputChange: AssetEditFieldChange
}

export function TechnicalTab({ formData, handleInputChange }: TechnicalTabProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Technical Details</CardTitle>
        <CardDescription>Technical specifications and manufacturer information</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="manufacturer">Manufacturer</Label>
            <Input
              id="manufacturer"
              value={formData.manufacturer}
              onChange={(e) => handleInputChange('manufacturer', e.target.value)}
              placeholder="Enter manufacturer name"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="rfid">RFID Tag</Label>
            <Input
              id="rfid"
              value={formData.rfid}
              onChange={(e) => handleInputChange('rfid', e.target.value)}
              placeholder="Enter RFID tag"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <Label htmlFor="size">Size</Label>
            <Input
              id="size"
              value={formData.size}
              onChange={(e) => handleInputChange('size', e.target.value)}
              placeholder="Enter size"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="uom">Unit of Measure</Label>
            <Input
              id="uom"
              value={formData.uom}
              onChange={(e) => handleInputChange('uom', e.target.value)}
              placeholder="e.g., Pieces, Meters"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="productionHoursDaily">Production Hours/Day</Label>
            <Input
              id="productionHoursDaily"
              type="number"
              step="0.01"
              value={formData.productionHoursDaily === 0 ? '' : formData.productionHoursDaily?.toString() || ''}
              onChange={(e) => {
                const value = e.target.value === '' ? 0 : Number(e.target.value) || 0;
                handleInputChange('productionHoursDaily', value);
              }}
              onBlur={(e) => {
                if (e.target.value === '') {
                  handleInputChange('productionHoursDaily', 0);
                }
              }}
              placeholder="0"
              min="0"
              max="24"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="outOfOrder">Out of Order</Label>
            <Select value={formData.outOfOrder} onValueChange={(value) => handleInputChange('outOfOrder', value)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="No">No</SelectItem>
                <SelectItem value="Yes">Yes</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="isActive">Is Active</Label>
            <Select value={formData.isActive} onValueChange={(value) => handleInputChange('isActive', value)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Yes">Yes</SelectItem>
                <SelectItem value="No">No</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
