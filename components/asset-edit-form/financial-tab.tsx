import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { AssetEditFormData, AssetEditFieldChange } from "./types"

interface FinancialTabProps {
  formData: AssetEditFormData
  handleInputChange: AssetEditFieldChange
}

export function FinancialTab({ formData, handleInputChange }: FinancialTabProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Financial Information</CardTitle>
        <CardDescription>Pricing and financial details</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <Label htmlFor="costPrice">Cost Price (S$)</Label>
            <Input
              id="costPrice"
              type="number"
              step="0.01"
              value={formData.costPrice === 0 ? '' : formData.costPrice?.toString() || ''}
              onChange={(e) => {
                const value = e.target.value === '' ? 0 : Number(e.target.value) || 0;
                handleInputChange('costPrice', value);
              }}
              onBlur={(e) => {
                if (e.target.value === '') {
                  handleInputChange('costPrice', 0);
                }
              }}
              placeholder="0.00"
              min="0"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="purchasePrice">Purchase Price (S$)</Label>
            <Input
              id="purchasePrice"
              type="number"
              step="0.01"
              value={formData.purchasePrice === 0 ? '' : formData.purchasePrice?.toString() || ''}
              onChange={(e) => {
                const value = e.target.value === '' ? 0 : Number(e.target.value) || 0;
                handleInputChange('purchasePrice', value);
              }}
              onBlur={(e) => {
                if (e.target.value === '') {
                  handleInputChange('purchasePrice', 0);
                }
              }}
              placeholder="0.00"
              min="0"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="salesPrice">Sales Price (S$)</Label>
            <Input
              id="salesPrice"
              type="number"
              step="0.01"
              value={formData.salesPrice === 0 ? '' : formData.salesPrice?.toString() || ''}
              onChange={(e) => {
                const value = e.target.value === '' ? 0 : Number(e.target.value) || 0;
                handleInputChange('salesPrice', value);
              }}
              onBlur={(e) => {
                if (e.target.value === '') {
                  handleInputChange('salesPrice', 0);
                }
              }}
              placeholder="0.00"
              min="0"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="expectedLifeSpan">Expected Life Span (years)</Label>
          <Input
            id="expectedLifeSpan"
            type="number"
            value={formData.expectedLifeSpan === 0 ? '' : formData.expectedLifeSpan?.toString() || ''}
            onChange={(e) => {
              const value = e.target.value === '' ? 0 : Number(e.target.value) || 0;
              handleInputChange('expectedLifeSpan', value);
            }}
            onBlur={(e) => {
              if (e.target.value === '') {
                handleInputChange('expectedLifeSpan', 0);
              }
            }}
            placeholder="5"
            min="0"
            className="max-w-xs"
          />
        </div>
      </CardContent>
    </Card>
  )
}
