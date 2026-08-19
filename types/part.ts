export interface Part {
  id: string
  partNumber: string
  name: string
  sku: string // SKU code for inventory tracking
  materialCode: string // Material code for categorization
  description?: string
  category: string
  department: string // Department that manages this part
  
  // Image Information
  imageSrc?: string // Part image URL
  imageFile?: File | null // Image file for upload (frontend only)
  
  // External References
  hyperlink?: string // External hyperlink for part documentation, specifications, etc.
  
  // Asset references - optimized for querying.
  // NOTE: the parts LIST endpoint returns only the first 2 entries here (payload cap) plus the total in
  // `linkedAssetsCount`. The full array is available from `GET /parts/[id]`. Edit/detail views fetch the
  // full part so they never round-trip a truncated array back to the DB (would drop linked assets on save).
  linkedAssets: Array<{
    assetId: string
    assetName: string
    assetDepartment: string
    quantityInAsset: number
    lastUsed?: string
    replacementFrequency?: number
    criticalLevel?: 'low' | 'medium' | 'high'
  }>
  linkedAssetsCount?: number // total count when `linkedAssets` is the bounded list-view preview

  // Inventory management
  quantity: number // Current stock quantity
  minStockLevel: number
  unitPrice: number
  totalValue: number
  
  // Supply chain
  supplier: string
  supplierCode?: string
  leadTime?: number
  lastPurchaseDate?: string
  lastPurchasePrice?: number
  
  // Vendor and procurement information
  purchaseOrderNumber?: string // Purchase Order Number (PO)
  vendorName?: string // Vendor Name
  vendorContact?: string // Vendor Contact information
  
  // Location & Storage
  location: string
  place?: string
  alternativeLocations?: string[]
  
  // Usage tracking
  totalConsumed: number
  averageMonthlyUsage: number
  lastUsedDate?: string
  
  // Status & metadata
  status: 'active' | 'inactive' | 'discontinued'
  isStockItem: boolean
  isCritical: boolean
  stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock'
  departmentsServed: string[]
  
  createdAt?: Date | string
  updatedAt?: Date | string
}

export interface PartUpdateData extends Partial<Omit<Part, "id" | "createdAt" | "updatedAt">> {}

export interface PartsState {
  parts: Part[]
  filteredParts: Part[]
  searchTerm: string
  categoryFilter: string
  departmentFilter: string
  isLoading: boolean
  isDialogOpen: boolean
  selectedPart: Part | null

  // Actions
  setParts: (parts: Part[]) => void
  addPart: (part: Omit<Part, "id" | "createdAt" | "updatedAt">) => void
  updatePart: (id: string, updates: Partial<Part>) => void
  deletePart: (id: string) => void
  setSearchTerm: (term: string) => void
  setCategoryFilter: (category: string) => void
  setDepartmentFilter: (department: string) => void
  setLoading: (loading: boolean) => void
  setDialogOpen: (open: boolean) => void
  setSelectedPart: (part: Part | null) => void
  filterParts: () => void
  fetchParts: () => Promise<void>
}
