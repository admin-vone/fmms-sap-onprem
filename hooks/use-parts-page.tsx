"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Package } from "lucide-react";
import { useDebounce } from "@/hooks/use-debounce";
import type { Part } from "@/types/part";
import type { Department } from "@/types/department";
import type { Location } from "@/types/location";
import { toast } from "sonner";
import { useAuthStore } from "@/stores/auth-store";
import { uploadToCloudinary, deleteFromCloudinary } from "@/lib/cloudinary-config";
import { fetchAllListPages } from "@/lib/fetch-all-pages";
import { apiClient, ApiError } from "@/lib/api";
import { useConfirm } from "@/components/common/confirm-dialog";
import { useLocationsQuery } from "@/hooks/use-locations-query";

export function usePartsPage() {
  const { confirm, dialog } = useConfirm()
  const [searchTerm, setSearchTerm] = useState("")
  const [departmentFilter, setDepartmentFilter] = useState("all")
  const [categoryFilter, setCategoryFilter] = useState("all")
  const [stockFilter, setStockFilter] = useState("all")
  const [locationFilter, setLocationFilter] = useState("all")
  const [parts, setParts] = useState<Part[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [selectedPart, setSelectedPart] = useState<Part | null>(null)
  const [isReportOpen, setIsReportOpen] = useState(false)
  const [isInventoryHistoryOpen, setIsInventoryHistoryOpen] = useState(false)
  const [historyPart, setHistoryPart] = useState<Part | null>(null)
  const [isDetailDialogOpen, setIsDetailDialogOpen] = useState(false)
  const [selectedPartForDetail, setSelectedPartForDetail] = useState<Part | null>(null)
  const [departments, setDepartments] = useState<Department[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [availableAssets, setAvailableAssets] = useState<Array<{ id: string; name: string; department: string }>>([])
  const [newlyAddedCategories, setNewlyAddedCategories] = useState<string[]>([])
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({})
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [showVendorColumns, setShowVendorColumns] = useState(false)
  const [activeTab, setActiveTab] = useState("inventory")
  const debouncedSearchTerm = useDebounce(searchTerm, 300)
  // Typed into the location filter's own search box; queried server-side so the option list stays
  // correct no matter how many locations exist.
  const [locationSearch, setLocationSearch] = useState("")
  const debouncedLocationSearch = useDebounce(locationSearch, 300)

  const { user } = useAuthStore()
  const isAdmin = user?.accessLevel === 'super_admin' || user?.accessLevel === 'department_admin'
  const isSuperAdmin = user?.accessLevel === 'super_admin'
  const canCreateParts = !!user // Everyone can create parts

  // Form state for create/edit
  const [formData, setFormData] = useState<Partial<Part>>({
    partNumber: "",
    name: "",
    sku: "",
    materialCode: "",
    description: "",
    category: "",
    department: "",
    linkedAssets: [],
    quantity: 0,
    minStockLevel: 0,
    unitPrice: 0,
    supplier: "",
    // New vendor and procurement fields
    purchaseOrderNumber: "",
    vendorName: "",
    vendorContact: "",
    location: "",
    place: "",
    totalValue: 0,
    totalConsumed: 0,
    averageMonthlyUsage: 0,
    status: "active",
    isStockItem: true,
    isCritical: false,
    // Image fields
    imageSrc: "",
    imageFile: null,
  })

  // Load data from APIs
  useEffect(() => {
    fetchParts(true) // Enable auto-sync on first load
    fetchDepartments()
    fetchLocations()
    fetchAssets()
  }, [])

  // Auto-select department for non-super admin users
  useEffect(() => {
    if (user && !isSuperAdmin && user.department && !formData.department) {
      setFormData(prev => ({ ...prev, department: user.department }))
    }
  }, [user, isSuperAdmin, formData.department])

  // Clear location when department changes (for super admins)
  useEffect(() => {
    if (isSuperAdmin && formData.department) {
      // Keep location if it belongs to the new department
      const availableLocationsForDept = locations.filter(loc => loc.department === formData.department)
      if (formData.location && !availableLocationsForDept.some(loc => loc.name === formData.location)) {
        setFormData(prev => ({ ...prev, location: "" }))
      }
    }
  }, [formData.department, locations, isSuperAdmin])

  const fetchParts = async (autoSync = false) => {
    setIsLoading(true)
    try {
      const data = await apiClient.get<any>('/parts', { cache: 'no-cache' })

      if (data.success) {
        const partsData = data.data.parts || []
        console.log('[PART FETCH DEBUG] Fetched parts count:', partsData.length)
        console.log('[PART FETCH DEBUG] Test part current quantity:', partsData.find((p: { name: string }) => p.name === 'test part')?.quantity)
        setParts(partsData)
        
        // Auto-sync if no parts are found and autoSync is enabled (only for super admin)
        if (autoSync && partsData.length === 0 && user?.accessLevel === 'super_admin') {
          return // syncPartsFromAssets will call fetchParts again
        }
        
        // For department admins, show a helpful message when no parts are found
        if (autoSync && partsData.length === 0 && user?.accessLevel === 'department_admin') {
          console.log('No parts found for department admin. Parts may need to be synced.')
          toast.info('No parts found. Click "Sync from Assets" if you have assets with parts configured.')
        }
      } else {
        toast.error(data.message || 'Failed to fetch parts')
      }
    } catch (error) {
      console.error('Error fetching parts:', error)
      toast.error('Failed to fetch parts')
    } finally {
      setIsLoading(false)
    }
  }

  const fetchDepartments = async () => {
    try {
      const data = await apiClient.get<any>('/departments')

      if (data.success) {
        setDepartments(data.data?.departments || [])
      } else {
        console.error('Failed to fetch departments:', data.message)
      }
    } catch (error) {
      console.error('Error fetching departments:', error)
    }
  }

  const fetchLocations = async () => {
    try {
      // The dropdown must list every location; the list endpoint caps page size.
      const data = await fetchAllListPages('/api/locations', new URLSearchParams(), 'locations')

      if (data?.success) {
        const allLocations = data.data?.locations || []

        setLocations(allLocations)
        console.log(`[LOCATIONS] Loaded ${allLocations.length} total locations for dropdown`)
      } else {
        console.error('Failed to fetch locations:', data?.message)
      }
    } catch (error) {
      console.error('Error fetching locations:', error)
    }
  }

  const fetchAssets = async () => {
    try {
      // Get auth token and include it in headers
      const token = localStorage.getItem('auth-token')
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      }
      
      if (token) {
        headers['Authorization'] = `Bearer ${token}`
      }
      
      // The dropdown must list every asset; the list endpoint caps page size, so page through.
      const data = await fetchAllListPages('/api/assets', new URLSearchParams(), 'assets', {
        method: 'GET',
        headers,
      })

      if (data?.success) {
        const assetsList = data.data?.assets || []
        // Transform assets to simple structure for dropdown
        const transformedAssets = assetsList.map((asset: any) => ({
          id: asset.id,
          name: asset.assetName || asset.name,
          department: asset.department || "N/A"
        }))
        setAvailableAssets(transformedAssets)
        console.log(`[ASSET FETCH] Loaded ${transformedAssets.length} assets for selection`)
      } else {
        console.error('Failed to fetch assets:', data.message)
      }
    } catch (error) {
      console.error('Error fetching assets:', error)
    }
  }


  // Memoized so its identity is stable across unrelated re-renders — lets the memoized PartsTable skip
  // re-rendering when only unrelated page state (e.g. a dialog) changes.
  const filteredParts = useMemo(() => parts.filter((part) => {
    const matchesSearch = debouncedSearchTerm === "" ||
      part.name.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
      part.partNumber.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
      part.sku.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
      part.materialCode.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
      part.supplier.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
      (part.vendorName && part.vendorName.toLowerCase().includes(debouncedSearchTerm.toLowerCase())) ||
      (part.purchaseOrderNumber && part.purchaseOrderNumber.toLowerCase().includes(debouncedSearchTerm.toLowerCase())) ||
      (part.vendorContact && part.vendorContact.toLowerCase().includes(debouncedSearchTerm.toLowerCase())) ||
      (part.location && part.location.toLowerCase().includes(debouncedSearchTerm.toLowerCase()))

    const matchesDepartment = departmentFilter === "all" || part.department === departmentFilter
    const matchesCategory = categoryFilter === "all" || part.category === categoryFilter
    const matchesLocation = locationFilter === "all" || 
      (locationFilter === "no_location" && (!part.location || part.location === "")) ||
      part.location === locationFilter
    const matchesStock = stockFilter === "all" || 
      (stockFilter === "low" && part.quantity <= part.minStockLevel) ||
      (stockFilter === "normal" && part.quantity > part.minStockLevel)

    return matchesSearch && matchesDepartment && matchesCategory && matchesLocation && matchesStock
  }), [parts, debouncedSearchTerm, departmentFilter, categoryFilter, locationFilter, stockFilter])

  // Calculate summary statistics
  const totalParts = filteredParts.length
  const lowStockParts = filteredParts.filter(part => part.quantity <= part.minStockLevel).length
  const totalValue = filteredParts.reduce((sum, part) => sum + (part.quantity * part.unitPrice), 0)
  const uniqueDepartments = [...new Set(parts.map(part => part.department))]
  const uniqueCategories = [...new Set(parts.map(part => part.category))]
  /**
   * Location filter options come from the LOCATIONS master, not from the loaded parts.
   *
   * Deriving them from `parts` had two faults: a location with no parts yet (ASRS CR2) never
   * appeared, and because `parts` is one page, the list was already incomplete for locations that
   * DO have parts. Searching server-side keeps it correct however many locations exist.
   */
  const { data: locationOptionsData } = useLocationsQuery({
    search: debouncedLocationSearch || undefined,
    limit: 100,
    status: 'active',
  })
  const uniqueLocations: string[] = [
    ...new Set(
      ((locationOptionsData as any)?.data?.locations ?? [])
        .map((location: any) => location.name)
        .filter(Boolean) as string[]
    ),
  ]
  const existingCategories = [...new Set([...parts.map(part => part.category).filter(Boolean), ...newlyAddedCategories])]

  // Validation functions
  const validateField = (field: string, value: any): string => {
    switch (field) {
      case 'partNumber':
        if (!value || value.trim() === '') return 'Part Number is required'
        if (value.length < 3) return 'Part Number must be at least 3 characters'
        return ''
      case 'name':
        if (!value || value.trim() === '') return 'Part Name is required'
        if (value.length < 2) return 'Part Name must be at least 2 characters'
        return ''
      case 'sku':
        if (!value || value.trim() === '') return 'SKU Code is required'
        if (value.length < 3) return 'SKU Code must be at least 3 characters'
        return ''
      case 'materialCode':
        if (!value || value.trim() === '') return 'Material Code is required'
        if (value.length < 3) return 'Material Code must be at least 3 characters'
        return ''
      case 'category':
        if (!value || value.trim() === '') return 'Category is required'
        return ''
      case 'department':
        if (!value || value.trim() === '') return 'Department is required'
        return ''
      case 'supplier':
        if (!value || value.trim() === '') return 'Supplier is required'
        return ''
      case 'quantity':
        if (value < 0) return 'Quantity cannot be negative'
        return ''
      case 'minStockLevel':
        if (value < 0) return 'Minimum stock level cannot be negative'
        return ''
      case 'unitPrice':
        if (value < 0) return 'Unit price cannot be negative'
        return ''
      default:
        return ''
    }
  }

  const validateForm = (): boolean => {
    const requiredFields = ['partNumber', 'name', 'sku', 'materialCode', 'category', 'department', 'supplier']
    const errors: Record<string, string> = {}
    
    // Validate required fields
    requiredFields.forEach(field => {
      const error = validateField(field, formData[field as keyof Part])
      if (error) {
        errors[field] = error
      }
    })

    // Validate numeric fields
    const numericFields = ['quantity', 'minStockLevel', 'unitPrice']
    numericFields.forEach(field => {
      if (formData[field as keyof Part] !== undefined) {
        const error = validateField(field, formData[field as keyof Part])
        if (error) {
          errors[field] = error
        }
      }
    })

    // Linked assets are OPTIONAL — deliberately not validated.
    //
    // A part does not have to belong to an asset: consumables, general stock and anything bought
    // before its asset exists are all legitimate. Requiring at least one also made EXISTING parts
    // uneditable — opening a part with no links and changing its price was refused with "Please fix
    // the validation errors before submitting", with no way to satisfy the rule short of inventing
    // an asset link. Nothing server-side requires it: `models/Part.ts` does not mark `linkedAssets`
    // required, so this was a UI-only rule that blocked real work.

    // Validate location belongs to department (if provided)
    if (formData.location && formData.department) {
      const selectedLocation = locations.find(loc => loc.name === formData.location)
      if (selectedLocation && selectedLocation.department !== formData.department) {
        errors.location = 'Selected location does not belong to the selected department'
      }
    }

    setValidationErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleInputChange = (field: keyof Part, value: any) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }))
    
    // Clear validation error for this field when user starts typing
    if (validationErrors[field]) {
      setValidationErrors(prev => {
        const newErrors = { ...prev }
        delete newErrors[field]
        return newErrors
      })
    }

    // Special handling for linkedAssets - clear error when assets are selected
    if (field === 'linkedAssets' && value && value.length > 0) {
      setValidationErrors(prev => {
        const newErrors = { ...prev }
        delete newErrors.linkedAssets
        return newErrors
      })
    }
  }

  const handleAddNewCategory = (categoryName: string) => {
    if (!newlyAddedCategories.includes(categoryName)) {
      setNewlyAddedCategories(prev => [...prev, categoryName])
    }
  }

  const handleSubmit = async (isEdit: boolean = false) => {
    // Validate form before submission
    if (!validateForm()) {
      toast.error('Please fix the validation errors before submitting')
      return
    }

    setIsLoading(true)
    setIsUploadingImage(true)
    try {
      // Get auth token for API calls
      const token = localStorage.getItem('auth-token')
      if (!token) {
        toast.error('Authentication required. Please log in again.')
        setIsLoading(false)
        setIsUploadingImage(false)
        return
      }

      // Handle image upload first if there's a new image
      let imageUrl = formData.imageSrc || ''
      if (formData.imageFile) {
        console.log('🖼️ UPLOADING PART IMAGE')
        try {
          imageUrl = await uploadToCloudinary(formData.imageFile, 'parts/images')
          console.log('🖼️ Part image upload result:', imageUrl)
          toast.success('Part image uploaded successfully!')
          
          // If editing and there was a previous image, delete it
          if (isEdit && selectedPart?.imageSrc && selectedPart.imageSrc !== imageUrl && !selectedPart.imageSrc.includes('placeholder')) {
            try {
              console.log('🗑️ Deleting old part image:', selectedPart.imageSrc)
              await deleteFromCloudinary(selectedPart.imageSrc)
            } catch (deleteError) {
              console.warn('Failed to delete old image:', deleteError)
            }
          }
        } catch (error) {
          console.error('🖼️ Part image upload failed:', error)
          toast.error('Part image upload failed')
          imageUrl = formData.imageSrc || '' // Keep original on failure
        }
      }

      setIsUploadingImage(false)

      // Prepare request data
      const requestData = {
        partNumber: formData.partNumber,
        name: formData.name,
        sku: formData.sku,
        materialCode: formData.materialCode,
        description: formData.description || '',
        category: formData.category,
        department: formData.department,
        linkedAssets: formData.linkedAssets || [],
        quantity: Number(formData.quantity) || 0,
        minStockLevel: Number(formData.minStockLevel) || 0,
        unitPrice: Number(formData.unitPrice) || 0,
        supplier: formData.supplier,
        // New vendor and procurement fields
        purchaseOrderNumber: formData.purchaseOrderNumber || '',
        vendorName: formData.vendorName || '',
        vendorContact: formData.vendorContact || '',
        location: formData.location,
        place: formData.place || '',
        isStockItem: formData.isStockItem ?? true,
        isCritical: formData.isCritical ?? false,
        // Image field
        imageSrc: imageUrl,
        // External reference
        hyperlink: formData.hyperlink || ''
      }

      // Debug logging
      console.log('[PART FRONTEND DEBUG] Form Data linkedAssets:', formData.linkedAssets)
      console.log('[PART FRONTEND DEBUG] Request Data being sent:', requestData)
      console.log('[PART FRONTEND DEBUG] Is Edit operation:', isEdit)
      console.log('[PART FRONTEND DEBUG] Selected Part ID:', selectedPart?.id)
      console.log('[PART FRONTEND DEBUG] Original quantity from selectedPart:', selectedPart?.quantity)
      console.log('[PART FRONTEND DEBUG] New quantity being sent:', requestData.quantity)

      const data: any = isEdit && selectedPart
        ? await apiClient.put<any>(`/parts/${selectedPart.id}`, requestData)
        : await apiClient.post<any>('/parts', requestData)

      if (data.success) {
        const savedPart = data.data;
        
        
        if (isEdit) {
          // Update part in the list
          setParts(prev => prev.map(p => p.id === selectedPart?.id ? savedPart : p))
          toast.success(data.message || 'Part updated successfully')
          setIsEditDialogOpen(false)
        } else {
          // Add new part to the list
          setParts(prev => [...prev, savedPart])
          toast.success(data.message || 'Part created successfully')
          setIsCreateDialogOpen(false)
        }


        // Linked-asset BOM sync now runs server-side inside the part create/update
        // request itself — no browser-side follow-up calls.

        // Reset form
        setFormData({
          partNumber: "",
          name: "",
          sku: "",
          materialCode: "",
          description: "",
          category: "",
          department: !isSuperAdmin ? user?.department || "" : "",
          linkedAssets: [],
          quantity: 0,
          minStockLevel: 0,
          unitPrice: 0,
          supplier: "",
          // New vendor and procurement fields
          purchaseOrderNumber: "",
          vendorName: "",
          vendorContact: "",
          location: "",
          place: "",
          totalValue: 0,
          totalConsumed: 0,
          averageMonthlyUsage: 0,
          status: "active",
          isStockItem: true,
          isCritical: false,
          // Image fields
          imageSrc: "",
          imageFile: null,
        })
        setSelectedPart(null)
        setValidationErrors({}) // Clear validation errors
      } else {
        toast.error(data.message || 'Failed to save part')
      }
    } catch (error) {
      console.error('Error saving part:', error)

      if (!(error instanceof ApiError)) {
        toast.error('Network error. Please check your connection and try again.')
        return
      }

      const message = error.body?.message || error.message
      const errors: string[] | undefined = error.body?.errors

      if (error.status === 409) {
        toast.error(`Validation Error: ${message}`)
        if (message.toLowerCase().includes('part number')) {
          setValidationErrors(prev => ({ ...prev, partNumber: message }))
        } else if (message.toLowerCase().includes('sku')) {
          setValidationErrors(prev => ({ ...prev, sku: message }))
        }
      } else if (error.status === 403) {
        toast.error('You do not have permission to perform this action')
      } else if (error.status === 400 && errors) {
        toast.error(`Validation errors: ${errors.join(', ')}`)

        // Try to map backend array of error strings to frontend fields
        const newErrors: Record<string, string> = {}
        errors.forEach((errStr: string) => {
          const errLower = errStr.toLowerCase()
          if (errLower.includes('part number')) newErrors.partNumber = errStr
          else if (errLower.includes('name')) newErrors.name = errStr
          else if (errLower.includes('sku')) newErrors.sku = errStr
          else if (errLower.includes('material')) newErrors.materialCode = errStr
          else if (errLower.includes('category')) newErrors.category = errStr
          else if (errLower.includes('department')) newErrors.department = errStr
          else if (errLower.includes('location')) newErrors.location = errStr
          else if (errLower.includes('supplier')) newErrors.supplier = errStr
        })
        if (Object.keys(newErrors).length > 0) {
          setValidationErrors(prev => ({ ...prev, ...newErrors }))
        }
      } else {
        toast.error(message || 'Failed to save part')
      }
    } finally {
      setIsLoading(false)
      setIsUploadingImage(false)
    }
  }

  const handleEdit = useCallback(async (part: Part) => {
    // The list row carries only the first 2 linkedAssets (payload cap). Editing off that truncated row
    // and saving would DROP the rest from the DB, so always re-fetch the full part first.
    let fullPart = part
    try {
      const res = await apiClient.get<any>(`/parts/${part.id}`)
      if (res?.data) fullPart = res.data as Part
    } catch (error) {
      console.error('Error loading part for edit:', error)
      toast.error(error instanceof ApiError && error.status === 403
        ? 'You do not have permission to edit this part'
        : 'Could not load the part for editing. Please try again.')
      return
    }

    setSelectedPart(fullPart)
    // For non-super admin users, ensure department is set to their department
    const editFormData = {
      ...fullPart,
      department: isSuperAdmin ? fullPart.department : (user?.department || fullPart.department)
    }

    setFormData(editFormData)
    setValidationErrors({}) // Clear any existing validation errors
    setIsEditDialogOpen(true)
  }, [isSuperAdmin, user])

  const handleDelete = useCallback(async (partId: string) => {
    const ok = await confirm({
      title: 'Delete Part',
      description: 'Are you sure you want to delete this part? This action cannot be undone.',
    })
    if (!ok) {
      return
    }

    try {
      const token = localStorage.getItem('auth-token')
      if (!token) {
        toast.error('Authentication required. Please log in again.')
        return
      }

      const data = await apiClient.delete<any>(`/parts/${partId}`)

      if (data.success) {
        // Remove part from the list. Asset-BOM cleanup now happens server-side
        // inside the DELETE request itself.
        setParts(prev => prev.filter(p => p.id !== partId))
        toast.success('Part deleted successfully')
      } else {
        toast.error(data.message || 'Failed to delete part')
      }
    } catch (error) {
      console.error('Error deleting part:', error)

      if (error instanceof ApiError) {
        toast.error(error.status === 403
          ? 'You do not have permission to delete this part'
          : error.message || 'Failed to delete part')
      } else {
        toast.error('Network error. Please check your connection and try again.')
      }
    }
  }, [confirm])

  const handleViewHistory = useCallback((part: Part) => {
    setHistoryPart(part)
    setIsInventoryHistoryOpen(true)
  }, [])

  const handleViewDetail = useCallback(async (part: Part) => {
    // The list row carries only the first 2 linkedAssets; fetch the full part so the detail shows all.
    let fullPart = part
    try {
      const res = await apiClient.get<any>(`/parts/${part.id}`)
      if (res?.data) fullPart = res.data as Part
    } catch (error) {
      console.error('Error loading part detail:', error)
      // Non-fatal: fall back to the (bounded) list row so the dialog still opens.
    }
    setSelectedPartForDetail(fullPart)
    setIsDetailDialogOpen(true)
  }, [])

  const getStockStatus = useCallback((part: Part) => {
    if (part.quantity <= part.minStockLevel) {
      return { 
        badge: <Badge variant="destructive">Low Stock</Badge>,
        icon: <AlertTriangle className="h-4 w-4 text-red-600" />
      }
    }
    return {
      badge: <Badge variant="secondary" className="bg-green-100 text-green-800 hover:bg-green-100">In Stock</Badge>,
      icon: <Package className="h-4 w-4 text-green-600" />
    }
  }, [])

  
  return {
    searchTerm, setSearchTerm,
    departmentFilter, setDepartmentFilter,
    categoryFilter, setCategoryFilter,
    stockFilter, setStockFilter,
    locationFilter, setLocationFilter,
    parts,
    isLoading,
    isCreateDialogOpen, setIsCreateDialogOpen,
    isEditDialogOpen, setIsEditDialogOpen,
    isReportOpen, setIsReportOpen,
    isInventoryHistoryOpen, setIsInventoryHistoryOpen,
    historyPart,
    isDetailDialogOpen, setIsDetailDialogOpen,
    selectedPartForDetail,
    departments,
    locations,
    availableAssets,
    validationErrors, setValidationErrors,
    showVendorColumns, setShowVendorColumns,
    activeTab, setActiveTab,
    formData,
    filteredParts,
    totalParts, lowStockParts, totalValue,
    handleInputChange,
    handleAddNewCategory,
    handleSubmit,
    handleEdit,
    handleDelete,
    handleViewHistory,
    handleViewDetail,
    getStockStatus,
    user,
    isAdmin, isSuperAdmin, canCreateParts,
    existingCategories,
    uniqueDepartments, uniqueCategories, uniqueLocations,
    locationSearch, setLocationSearch,
    dialog,
  };
}
