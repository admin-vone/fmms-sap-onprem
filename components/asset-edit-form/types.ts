/**
 * Shared types for the asset EDIT form and its extracted tab modules.
 *
 * These were declared inline in the 1,730-line `components/asset-edit-form.tsx`. They are moved here
 * so each tab can live in its own file (P8 god-file split). This is the EDIT form's own shape — it is
 * intentionally NOT `components/asset-creation-form/types.ts`'s `AssetFormData`: the two forms group
 * fields into different tabs, so the edit form keeps its own 6-tab layout (no field moves between
 * visible tabs — zero visual change).
 */

export interface EmployeeOption {
  id: string
  name: string
  role: string
  email: string
  department: string
}

export interface AssetEditFormData {
  // Basic Information
  assetName: string
  serialNo: string
  rfid: string
  category: string
  categoryName: string
  statusText: string
  statusColor: 'green' | 'yellow' | 'red'
  manufacturer: string
  description: string
  location: string
  department: string
  assetType: string
  condition: 'excellent' | 'good' | 'fair' | 'poor' | 'new'
  parentAsset: string
  productName: string
  assetClass: string
  constructionYear: number
  serviceStatus: string
  lastEnquiryDate: string
  lastEnquiryBy: string
  shelfLifeInMonth: number
  allocatedOn: string
  deleted: 'Yes' | 'No'

  // Image Management
  imageSrc: string
  imageFile: File | null
  qrCodeSrc: string
  qrCodeFile: File | null
  originalImageSrc: string // Track original for deletion
  originalQrCodeSrc: string // Track original for deletion

  // Financial Information
  costPrice: number
  purchasePrice: number
  salesPrice: number
  expectedLifeSpan: number

  // Dates
  purchaseDate: string
  commissioningDate: string
  warrantyStart: string
  endOfWarranty: string

  // Additional Details
  outOfOrder: 'Yes' | 'No'
  isActive: 'Yes' | 'No'
  allocated: string
  uom: string
  size: string
  productionHoursDaily: number

  // Complex Objects
  meteringEvents: any[]
  personnel: any[]
  files: any[]
  partsBOM: any[]
  warrantyDetails: any
  financials: any
  purchaseInfo: any
  associatedCustomer: any

  // Links for Files section
  links: Array<{
    id: string
    name: string
    url: string
    description?: string
    type: 'document' | 'manual' | 'specification' | 'image' | 'other'
  }>

  // Log property for compatibility
  log?: any
}

/** The field-change handler threaded to every tab. Matches asset-edit-form's `handleInputChange`. */
export type AssetEditFieldChange = (field: keyof AssetEditFormData, value: any) => void
