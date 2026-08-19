import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { AlertCircle } from "lucide-react"
import type { Department } from "@/types/department"
import { AssetImageUpload } from "@/components/asset-creation-form/asset-image-upload"
import type { AssetEditFormData, AssetEditFieldChange } from "./types"

interface BasicTabProps {
  formData: AssetEditFormData
  handleInputChange: AssetEditFieldChange
  handleBlur: (field: string) => void
  errors: Record<string, string>
  touched: Record<string, boolean>
  user: any
  departments: Department[]
  locations: any[]
}

export function BasicTab({
  formData,
  handleInputChange,
  handleBlur,
  errors,
  touched,
  user,
  departments,
  locations,
}: BasicTabProps) {
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Basic Asset Information</CardTitle>
          <CardDescription>Core details about the asset</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="assetName">Asset Name *</Label>
              <Input
                id="assetName"
                value={formData.assetName}
                onChange={(e) => handleInputChange('assetName', e.target.value)}
                onBlur={() => handleBlur('assetName')}
                placeholder="Enter asset name"
                className={`${errors.assetName && touched.assetName ? 'border-red-500 focus:border-red-500' : ''} ${touched.assetName && !errors.assetName && formData.assetName ? 'border-green-500 focus:border-green-500' : ''}`}
              />
              {errors.assetName && touched.assetName && (
                <p className="text-sm text-red-500 flex items-center gap-1">
                  <AlertCircle className="h-4 w-4" />
                  {errors.assetName}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="serialNo">Serial Number</Label>
              <Input
                id="serialNo"
                value={formData.serialNo}
                onChange={(e) => handleInputChange('serialNo', e.target.value)}
                placeholder="Enter serial number"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="category">Category *</Label>
              <Select value={formData.category} onValueChange={(value) => handleInputChange('category', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Equipment">Equipment</SelectItem>
                  <SelectItem value="Facilities">Facilities</SelectItem>
                  <SelectItem value="Products">Products</SelectItem>
                  <SelectItem value="Tools">Tools</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="categoryName">Category Name</Label>
              <Input
                id="categoryName"
                value={formData.categoryName}
                onChange={(e) => handleInputChange('categoryName', e.target.value)}
                placeholder="e.g., Heavy Machinery"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="department">Department *</Label>
              <Select
                value={formData.department}
                onValueChange={(value) => handleInputChange('department', value)}
                disabled={user?.accessLevel === 'department_admin'}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select department" />
                </SelectTrigger>
                <SelectContent className="max-h-[200px]">
                  {user?.accessLevel === 'super_admin'
                    ? departments.map((dept) => (
                        <SelectItem key={dept.id} value={dept.name}>
                          {dept.name}
                        </SelectItem>
                      ))
                    : (
                        <SelectItem value={user?.department || 'none'}>
                          {user?.department || 'No Department'}
                        </SelectItem>
                      )
                  }
                </SelectContent>
              </Select>
              {user?.accessLevel === 'department_admin' && (
                <p className="text-sm text-muted-foreground">
                  Department is auto-selected based on your role
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="location">Location</Label>
              <Select value={formData.location || 'none'} onValueChange={(value) => handleInputChange('location', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select location" />
                </SelectTrigger>
                <SelectContent className="max-h-[200px]">
                  <SelectItem value="none">No location assigned</SelectItem>
                  {locations
                    .filter(location =>
                      user?.accessLevel === 'super_admin' ||
                      location.department === (formData.department || user?.department)
                    )
                    .map((location: any) => (
                    <SelectItem key={location.id} value={location.name}>
                      {location.name} - {location.type}
                      {location.code && ` (${location.code})`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {locations.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No locations available. Contact admin to add locations.
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="statusText">Status</Label>
              <Select value={formData.statusText} onValueChange={(value) => handleInputChange('statusText', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Operational">Operational</SelectItem>
                  <SelectItem value="Available">Available</SelectItem>
                  <SelectItem value="In Maintenance">In Maintenance</SelectItem>
                  <SelectItem value="Out of Service">Out of Service</SelectItem>
                  <SelectItem value="In Stock">In Stock</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="condition">Condition</Label>
              <Select value={formData.condition} onValueChange={(value) => handleInputChange('condition', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select condition" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="excellent">Excellent</SelectItem>
                  <SelectItem value="good">Good</SelectItem>
                  <SelectItem value="fair">Fair</SelectItem>
                  <SelectItem value="poor">Poor</SelectItem>
                  <SelectItem value="new">New</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="assetType">Asset Type</Label>
              <Select value={formData.assetType} onValueChange={(value) => handleInputChange('assetType', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Tangible">Tangible</SelectItem>
                  <SelectItem value="Fixed Asset">Fixed Asset</SelectItem>
                  <SelectItem value="Consumable">Consumable</SelectItem>
                  <SelectItem value="Intangible">Intangible</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="parentAsset">Parent Asset</Label>
              <Input
                id="parentAsset"
                value={formData.parentAsset}
                onChange={(e) => handleInputChange('parentAsset', e.target.value)}
                placeholder="Enter parent asset"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="productName">Product Name</Label>
              <Input
                id="productName"
                value={formData.productName}
                onChange={(e) => handleInputChange('productName', e.target.value)}
                placeholder="Enter product name"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="assetClass">Asset Class</Label>
              <Select value={formData.assetClass} onValueChange={(value) => handleInputChange('assetClass', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select asset class" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Operating Assets">Operating Assets</SelectItem>
                  <SelectItem value="Non-Operating Assets">Non-Operating Assets</SelectItem>
                  <SelectItem value="Current Assets">Current Assets</SelectItem>
                  <SelectItem value="Fixed Assets">Fixed Assets</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="constructionYear">Construction Year</Label>
              <Input
                id="constructionYear"
                type="number"
                value={formData.constructionYear === new Date().getFullYear() ? '' : formData.constructionYear?.toString() || ''}
                onChange={(e) => {
                  const value = e.target.value === '' ? new Date().getFullYear() : parseInt(e.target.value) || new Date().getFullYear();
                  handleInputChange('constructionYear', value);
                }}
                onBlur={(e) => {
                  if (e.target.value === '') {
                    handleInputChange('constructionYear', new Date().getFullYear());
                  }
                }}
                placeholder={new Date().getFullYear().toString()}
                min="1900"
                max="2100"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="serviceStatus">Service Status</Label>
              <Select value={formData.serviceStatus} onValueChange={(value) => handleInputChange('serviceStatus', value)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select service status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Operational">Operational</SelectItem>
                  <SelectItem value="Non-Operational">Non-Operational</SelectItem>
                  <SelectItem value="Under Maintenance">Under Maintenance</SelectItem>
                  <SelectItem value="Retired">Retired</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => handleInputChange('description', e.target.value)}
              placeholder="Enter asset description"
              rows={3}
            />
          </div>

        </CardContent>
      </Card>

      <AssetImageUpload
        formData={formData as any}
        errors={errors}
        touched={touched}
        onChange={handleInputChange as any}
        onBlur={handleBlur}
      />
    </>
  )
}
