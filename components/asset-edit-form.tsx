"use client"

import { useState, useEffect, useMemo } from "react"
import { DialogFooter } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
// Textarea, Badge, Separator, Command/Popover, Users/Check, cn and AssetImageUpload moved to the
// extracted tab modules under ./asset-edit-form/ — removed here as no longer referenced.
import { Save, AlertCircle, Edit, Copy } from "lucide-react"
import { toast } from "sonner"
import { useUpdateAsset } from "@/hooks/use-assets-query"
import { useAuthStore } from "@/stores/auth-store"
import { assetsApi } from "@/lib/assets-api"
import { departmentsApi } from "@/lib/departments-api"
import { locationsApi } from "@/lib/locations-api"
import { uploadToCloudinary, deleteFromCloudinary } from "@/lib/cloudinary-config"
import type { Asset, AssetDetail } from "@/types/asset"
import type { Department } from "@/types/department"
import { useEmployees } from "@/hooks/use-employees"
import { PartsBOMTab } from "@/components/asset-creation-form/parts-bom-tab"
import { validateField, validateForm, isFormValid } from "@/components/asset-creation-form/validation"
import { ValidationSummary } from "@/components/asset-creation-form/validation-summary"
import { DuplicationDialog } from "@/components/common/duplication-dialog"
import type { AssetEditFormData, EmployeeOption } from "./asset-edit-form/types"
import { BasicTab } from "./asset-edit-form/basic-tab"
import { TechnicalTab } from "./asset-edit-form/technical-tab"
import { FinancialTab } from "./asset-edit-form/financial-tab"
import { PersonnelTab } from "./asset-edit-form/personnel-tab"
import { AdditionalTab } from "./asset-edit-form/additional-tab"

// EmployeeOption + AssetFormData moved to ./asset-edit-form/types.ts (P8 god-file split). Aliased so
// the ~30 `AssetFormData` references in this file stay unchanged.
type AssetFormData = AssetEditFormData

interface AssetEditFormProps {
  asset: Asset
  onSuccess?: () => void
  onCancel?: () => void
}

export function AssetEditForm({ asset, onSuccess, onCancel }: AssetEditFormProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingAsset, setIsLoadingAsset] = useState(true)
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [activeTab, setActiveTab] = useState("basic")
  const [departments, setDepartments] = useState<Department[]>([])
  const [locations, setLocations] = useState<any[]>([])
  const [showEmployeeDropdowns, setShowEmployeeDropdowns] = useState<Record<number, boolean>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [isDuplicationDialogOpen, setIsDuplicationDialogOpen] = useState(false)
  
  const { mutateAsync: updateAssetMutation } = useUpdateAsset()
  const { user } = useAuthStore()
  
  // Handle successful duplication
  const handleDuplicationSuccess = (newAssetData: any) => {
    console.log('✅ [Asset Edit] - Asset duplicated successfully:', newAssetData);
    
    // Show success message
    toast.success(`Asset "${newAssetData.newAsset?.assetName || 'Unknown'}" created successfully!`);
    
    // Call the onSuccess callback to refresh the assets list
    if (onSuccess) {
      onSuccess();
    }
  };
  
  // Check permissions - only super admin and department admin can edit assets
  const canEditAsset = user?.accessLevel === 'super_admin' || user?.accessLevel === 'department_admin'
  
  if (!canEditAsset) {
    return (
      <div className="text-center p-6">
        <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
        <h3 className="text-lg font-semibold">Access Denied</h3>
        <p className="text-muted-foreground">Only super administrators and department administrators can edit assets.</p>
      </div>
    )
  }
  
  const [formData, setFormData] = useState<AssetFormData>({
    assetName: '',
    serialNo: '',
    rfid: '',
    category: '',
    categoryName: '',
    statusText: 'Available',
    statusColor: 'green',
    manufacturer: '',
    description: '',
    location: '',
    department: '',
    assetType: 'Tangible',
    condition: 'new',
    parentAsset: '',
    productName: '',
    assetClass: 'Operating Assets',
    constructionYear: new Date().getFullYear(),
    serviceStatus: 'Operational',
    lastEnquiryDate: '',
    lastEnquiryBy: '',
    shelfLifeInMonth: 0,
    allocatedOn: '',
    deleted: 'No',
    // Image Management
    imageSrc: '',
    imageFile: null,
    qrCodeSrc: '',
    qrCodeFile: null,
    originalImageSrc: '',
    originalQrCodeSrc: '',
    costPrice: 0,
    purchasePrice: 0,
    salesPrice: 0,
    expectedLifeSpan: 5,
    purchaseDate: '',
    commissioningDate: '',
    warrantyStart: '',
    endOfWarranty: '',
    outOfOrder: 'No',
    isActive: 'Yes',
    allocated: '',
    uom: '',
    size: '',
    productionHoursDaily: 0,
    meteringEvents: [],
    personnel: [],
    files: [],
    links: [],
    partsBOM: [],
    warrantyDetails: {},
    financials: {},
    purchaseInfo: {},
    associatedCustomer: {},
  })

  // Fetch employees based on selected department or user's department
  const selectedDepartment = formData.department || user?.department
  
  // Enhanced employee fetching with better error handling
  const { data: employeesData, isLoading: isLoadingEmployees, error: employeesError } = useEmployees({
    department: selectedDepartment || undefined,
    status: 'active',
    fetchAll: true // Fetch all employees for dropdown
  })

  // Transform employees to match EmployeeOption interface with validation
  const employees: EmployeeOption[] = useMemo(() => {
    if (!employeesData?.data?.employees) return []
    
    return employeesData.data.employees
      .filter((emp: any) => emp && emp.name && emp.email) // Validate required fields
      .map((emp: any) => ({
        id: emp.id || emp._id,
        name: emp.name.trim(),
        role: emp.role || 'Employee',
        email: emp.email.toLowerCase(),
        department: emp.department || selectedDepartment || 'Unknown'
      }))
  }, [employeesData, selectedDepartment])

  // Enhanced error handling and department validation
  const isValidDepartment = Boolean(selectedDepartment)
  const hasEmployeesError = Boolean(employeesError)
  const shouldShowEmployeesNotFound = isValidDepartment && !isLoadingEmployees && employees.length === 0 && !hasEmployeesError

  // Debug logging with comprehensive information
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') {
      console.log('🔍 Personnel Assignment Debug:', {
        selectedDepartment,
        isValidDepartment,
        employeeCount: employees.length,
        isLoading: isLoadingEmployees,
        hasError: hasEmployeesError,
        error: employeesError,
        hasData: !!employeesData,
        userAccessLevel: user?.accessLevel,
        userDepartment: user?.department
      })
    }
  }, [selectedDepartment, employees.length, isLoadingEmployees, hasEmployeesError, employeesError, employeesData, user])

  // Personnel management functions
  const addPersonnel = () => {
    const newPerson = {
      id: `person_${Date.now()}`,
      name: '',
      role: '',
      email: '',
      phone: '',
      assignedDate: new Date().toISOString().split('T')[0],
      responsibilities: []
    }
    setFormData(prev => ({ ...prev, personnel: [...prev.personnel, newPerson] }))
  }

  const updatePersonnel = (index: number, field: string, value: any) => {
    const updatedPersonnel = formData.personnel.map((person, i) => 
      i === index ? { ...person, [field]: value } : person
    )
    setFormData(prev => ({ ...prev, personnel: updatedPersonnel }))
  }

  const removePersonnel = (index: number) => {
    const updatedPersonnel = formData.personnel.filter((_, i) => i !== index)
    setFormData(prev => ({ ...prev, personnel: updatedPersonnel }))
  }

  const handleEmployeeSelect = (index: number, employee: EmployeeOption) => {
    // Validate employee data before assignment
    if (!employee || !employee.name || !employee.email) {
      console.error('Invalid employee data:', employee)
      return
    }

    // Update all fields at once to avoid state conflicts
    const updatedPersonnel = formData.personnel.map((person, i) => 
      i === index ? { 
        ...person, 
        name: employee.name.trim(),
        role: employee.role || 'Employee',
        email: employee.email.toLowerCase(),
        // Set assignment date if not already set
        assignedDate: person.assignedDate || new Date().toISOString().split('T')[0]
      } : person
    )
    setFormData(prev => ({ ...prev, personnel: updatedPersonnel }))
    setShowEmployeeDropdowns(prev => ({ ...prev, [index]: false }))
    
    // Log successful assignment for debugging
    if (process.env.NODE_ENV === 'development') {
      console.log('✅ Employee assigned:', { 
        index, 
        employee: employee.name, 
        role: employee.role,
        department: employee.department 
      })
    }
  }

  const toggleEmployeeDropdown = (index: number) => {
    setShowEmployeeDropdowns(prev => ({ ...prev, [index]: !prev[index] }))
  }

  // Fetch departments and locations on component mount
  useEffect(() => {
    const fetchData = async () => {
      try {
        // Fetch departments
        const deptResponse = await departmentsApi.getAll()
        if (deptResponse.success) {
          setDepartments(deptResponse.data.departments)
        }

        // Fetch locations
        const locationsResponse = await locationsApi.getAll()
        if (locationsResponse.success) {
          setLocations(locationsResponse.data?.locations || [])
        }
      } catch (error) {
        console.error('Error fetching data:', error)
        toast.error('Failed to load form data')
      }
    }

    fetchData()
  }, [])

  // Load asset details on component mount
  useEffect(() => {
    const loadAssetDetails = async () => {
      try {
        setIsLoadingAsset(true)
        const response = await assetsApi.getAssetById(asset.id)
        
        if (response.success && response.data) {
          const assetDetail: AssetDetail = response.data
          
          // Populate form with asset data
          setFormData({
            assetName: assetDetail.assetName || '',
            serialNo: assetDetail.serialNo || '',
            rfid: assetDetail.rfid || '',
            category: assetDetail.category || '',
            categoryName: assetDetail.categoryName || '',
            statusText: assetDetail.statusText || 'Available',
            statusColor: assetDetail.statusColor || 'green',
            manufacturer: assetDetail.manufacturer || '',
            description: assetDetail.description || '',
            location: assetDetail.location || '',
            department: user?.accessLevel === 'department_admin' ? user.department : (assetDetail.department || ''),
            assetType: assetDetail.assetType || 'Tangible',
            condition: assetDetail.condition || 'good',
            parentAsset: assetDetail.parentAsset || '',
            productName: assetDetail.productName || '',
            assetClass: assetDetail.assetClass || 'Operating Assets',
            constructionYear: assetDetail.constructionYear || new Date().getFullYear(),
            serviceStatus: assetDetail.serviceStatus || 'Operational',
            lastEnquiryDate: assetDetail.lastEnquiryDate || '',
            lastEnquiryBy: assetDetail.lastEnquiryBy || '',
            shelfLifeInMonth: assetDetail.shelfLifeInMonth || 0,
            allocatedOn: assetDetail.allocatedOn || '',
            deleted: assetDetail.deleted || 'No',
            // Image Management
            imageSrc: assetDetail.imageSrc || '',
            imageFile: null,
            qrCodeSrc: assetDetail.qrCodeSrc || '',
            qrCodeFile: null,
            originalImageSrc: assetDetail.imageSrc || '',
            originalQrCodeSrc: assetDetail.qrCodeSrc || '',
            costPrice: assetDetail.costPrice || 0,
            purchasePrice: assetDetail.purchasePrice || 0,
            salesPrice: assetDetail.salesPrice || 0,
            expectedLifeSpan: assetDetail.expectedLifeSpan || 5,
            purchaseDate: assetDetail.purchaseDate || '',
            commissioningDate: assetDetail.commissioningDate || '',
            warrantyStart: assetDetail.warrantyStart || '',
            endOfWarranty: assetDetail.endOfWarranty || '',
            outOfOrder: assetDetail.outOfOrder || 'No',
            isActive: assetDetail.isActive || 'Yes',
            allocated: assetDetail.allocated || '',
            uom: assetDetail.uom || '',
            size: assetDetail.size || '',
            productionHoursDaily: assetDetail.productionHoursDaily || 0,
            meteringEvents: assetDetail.meteringEvents || [],
            personnel: assetDetail.personnel || [],
            // Separate files from links when loading (files are now stored as JSON strings)
            files: (() => {
              const allFiles = assetDetail.files || []
              const parsedFiles = allFiles.map(file => {
                try {
                  return typeof file === 'string' ? JSON.parse(file) : file
                } catch {
                  return file
                }
              })
              const regularFiles = parsedFiles.filter(file => !file.url && !file.isLink)
              return regularFiles
            })(),
            links: (() => {
              const allFiles = assetDetail.files || []
              const parsedFiles = allFiles.map(file => {
                try {
                  return typeof file === 'string' ? JSON.parse(file) : file
                } catch {
                  return file
                }
              })
              const existingLinks = parsedFiles.filter(file => file.url || file.isLink)
              const separateLinks = (assetDetail as any).links || []
              const combinedLinks = [...existingLinks, ...separateLinks]
              return combinedLinks
            })(),
            partsBOM: assetDetail.partsBOM || [],
            warrantyDetails: assetDetail.warrantyDetails || {},
            financials: assetDetail.financials || {},
            purchaseInfo: assetDetail.purchaseInfo || {},
            associatedCustomer: assetDetail.associatedCustomer || {},
          })
        } else {
          toast.error('Failed to load asset details')
        }
      } catch (error) {
        console.error('Error loading asset details:', error)
        toast.error('Error loading asset details')
      } finally {
        setIsLoadingAsset(false)
      }
    }

    loadAssetDetails()
  }, [asset.id])

  const handleInputChange = (field: keyof AssetFormData, value: any) => {
    // Handle special "none" value for location (convert to empty string)
    const processedValue = field === 'location' && value === 'none' ? '' : value
    
    setFormData(prev => ({
      ...prev,
      [field]: processedValue
    }))
    
    // Clear validation error for this field when user starts typing
    if (errors[field as string]) {
      setErrors(prev => {
        const newErrors = { ...prev }
        delete newErrors[field as string]
        return newErrors
      })
    }
  }

  const handleBlur = (field: string) => {
    setTouched(prev => ({ ...prev, [field]: true }))
    
    // Validate the field on blur
    const error = validateField(field, formData[field as keyof AssetFormData])
    if (error) {
      setErrors(prev => ({ ...prev, [field]: error }))
    }
  }

  // Helper functions for managing links
  const addLink = () => {
    const newLink = {
      id: `link-${Date.now()}`,
      name: '',
      url: '',
      description: '',
      type: 'document' as const
    }
    setFormData(prev => ({
      ...prev,
      links: [...prev.links, newLink]
    }))
  }

  const updateLink = (index: number, field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      links: prev.links.map((link, i) => 
        i === index ? { ...link, [field]: value } : link
      )
    }))
  }

  const removeLink = (index: number) => {
    setFormData(prev => ({
      ...prev,
      links: prev.links.filter((_, i) => i !== index)
    }))
  }

  // Image handling functions
  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>, type: 'asset' | 'qr') => {
    const file = event.target.files?.[0]
    if (!file) return

    // Validate file type
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
    if (!validTypes.includes(file.type)) {
      toast.error('Please upload a valid image file (JPEG, PNG, or WebP)')
      return
    }

    // Validate file size (max 5MB)
    const maxSize = 5 * 1024 * 1024
    if (file.size > maxSize) {
      toast.error('Image must be less than 5MB')
      return
    }

    try {
      setIsUploadingImage(true)
      
      // Create preview URL
      const reader = new FileReader()
      reader.onload = (e) => {
        const result = e.target?.result as string
        if (type === 'asset') {
          setFormData(prev => ({
            ...prev,
            imageFile: file,
            imageSrc: result
          }))
        } else {
          setFormData(prev => ({
            ...prev,
            qrCodeFile: file,
            qrCodeSrc: result
          }))
        }
      }
      reader.readAsDataURL(file)
    } catch (error) {
      console.error('Error handling image upload:', error)
      toast.error('Failed to process image')
    } finally {
      setIsUploadingImage(false)
    }
  }

  const removeImage = (type: 'asset' | 'qr') => {
    if (type === 'asset') {
      setFormData(prev => ({
        ...prev,
        imageFile: null,
        imageSrc: ''
      }))
    } else {
      setFormData(prev => ({
        ...prev,
        qrCodeFile: null,
        qrCodeSrc: ''
      }))
    }
  }

  const handleSubmit = async () => {
    // Validate form before submission
    const formErrors = validateForm(formData as any)
    setErrors(formErrors as Record<string, string>)
    
    if (!isFormValid(formErrors)) {
      toast.error('Please fix the validation errors before submitting')
      return
    }

    setIsLoading(true)
    try {

      console.log('🔄 PROCESSING IMAGE UPDATES')
      let imageUrl = formData.imageSrc
      let qrCodeUrl = formData.qrCodeSrc

      // Handle asset image update
      if (formData.imageFile) {
        console.log('🖼️ UPLOADING NEW ASSET IMAGE')
        try {
          imageUrl = await uploadToCloudinary(formData.imageFile, 'assets/images')
          console.log('🖼️ New asset image URL:', imageUrl)
          toast.success('Asset image uploaded successfully!')
          
          // Delete old image if it exists and is different
          if (formData.originalImageSrc && formData.originalImageSrc !== imageUrl && !formData.originalImageSrc.includes('placeholder')) {
            console.log('🗑️ Deleting old asset image:', formData.originalImageSrc)
            await deleteFromCloudinary(formData.originalImageSrc)
          }
        } catch (error) {
          console.error('🖼️ Asset image upload failed:', error)
          toast.error('Failed to upload asset image')
          imageUrl = formData.originalImageSrc // Keep original on failure
        }
      }

      // Handle QR code image update
      if (formData.qrCodeFile) {
        console.log('📱 UPLOADING NEW QR CODE IMAGE')
        try {
          qrCodeUrl = await uploadToCloudinary(formData.qrCodeFile, 'assets/qrcodes')
          console.log('📱 New QR code URL:', qrCodeUrl)
          toast.success('QR code image uploaded successfully!')
          
          // Delete old QR code if it exists and is different
          if (formData.originalQrCodeSrc && formData.originalQrCodeSrc !== qrCodeUrl && !formData.originalQrCodeSrc.includes('placeholder')) {
            console.log('🗑️ Deleting old QR code:', formData.originalQrCodeSrc)
            await deleteFromCloudinary(formData.originalQrCodeSrc)
          }
        } catch (error) {
          console.error('📱 QR code upload failed:', error)
          toast.error('Failed to upload QR code image')
          qrCodeUrl = formData.originalQrCodeSrc // Keep original on failure
        }
      }

      // Prepare update data, filtering out empty objects and arrays
      const updateData = {
        assetName: formData.assetName,
        serialNo: formData.serialNo,
        rfid: formData.rfid,
        category: formData.category,
        categoryName: formData.categoryName,
        statusText: formData.statusText,
        statusColor: formData.statusColor,
        manufacturer: formData.manufacturer,
        description: formData.description,
        location: formData.location,
        department: formData.department,
        assetType: formData.assetType,
        condition: formData.condition,
        parentAsset: formData.parentAsset,
        productName: formData.productName,
        assetClass: formData.assetClass,
        constructionYear: formData.constructionYear,
        serviceStatus: formData.serviceStatus,
        lastEnquiryDate: formData.lastEnquiryDate,
        lastEnquiryBy: formData.lastEnquiryBy,
        shelfLifeInMonth: formData.shelfLifeInMonth,
        allocatedOn: formData.allocatedOn,
        deleted: formData.deleted,
        // Include image URLs
        imageSrc: imageUrl,
        qrCodeSrc: qrCodeUrl,
        costPrice: formData.costPrice,
        purchasePrice: formData.purchasePrice,
        salesPrice: formData.salesPrice,
        expectedLifeSpan: formData.expectedLifeSpan,
        purchaseDate: formData.purchaseDate,
        commissioningDate: formData.commissioningDate,
        warrantyStart: formData.warrantyStart,
        endOfWarranty: formData.endOfWarranty,
        outOfOrder: formData.outOfOrder,
        isActive: formData.isActive,
        allocated: formData.allocated,
        uom: formData.uom,
        size: formData.size,
        productionHoursDaily: formData.productionHoursDaily,
        // Only include arrays if they have content
        ...(formData.meteringEvents && formData.meteringEvents.length > 0 && { meteringEvents: formData.meteringEvents }),
        ...(formData.personnel && formData.personnel.length > 0 && { personnel: formData.personnel }),
        // Merge existing files with new links into the files array
        ...(() => {
          const existingFiles = formData.files || []
          const linksAsFiles = (formData.links || []).map(link => ({
            // Convert link to file format that backend expects
            id: link.id,
            name: link.name,
            url: link.url,
            description: link.description,
            type: link.type,
            // Add common file properties that might be expected
            category: link.type || 'document',
            size: undefined,
            uploadDate: new Date().toISOString(),
            uploadedBy: undefined,
            // Mark as link for identification
            isLink: true
          }))
          const allFiles = [...existingFiles, ...linksAsFiles]
          const stringifiedFiles = allFiles.map(file => typeof file === 'object' ? JSON.stringify(file) : file)
          
          return allFiles.length > 0 ? { files: stringifiedFiles } : {}
        })(),
        ...(formData.partsBOM && formData.partsBOM.length > 0 && { partsBOM: formData.partsBOM }),
        // Only include objects if they have meaningful content - convert to strings if needed
        ...(formData.warrantyDetails && Object.keys(formData.warrantyDetails).length > 0 && { 
          warrantyDetails: typeof formData.warrantyDetails === 'object' 
            ? JSON.stringify(formData.warrantyDetails) 
            : formData.warrantyDetails 
        }),
        ...(formData.financials && Object.keys(formData.financials).length > 0 && { 
          financials: typeof formData.financials === 'object' 
            ? JSON.stringify(formData.financials) 
            : formData.financials 
        }),
        ...(formData.purchaseInfo && Object.keys(formData.purchaseInfo).length > 0 && { 
          purchaseInfo: typeof formData.purchaseInfo === 'object' 
            ? JSON.stringify(formData.purchaseInfo) 
            : formData.purchaseInfo 
        }),
        // Convert associatedCustomer object to string if it has content, otherwise exclude it
        ...(formData.associatedCustomer && Object.keys(formData.associatedCustomer).length > 0 && { 
          associatedCustomer: typeof formData.associatedCustomer === 'object' 
            ? JSON.stringify(formData.associatedCustomer) 
            : formData.associatedCustomer 
        }),
      }

      // Update the asset. BOM → parts sync (including stale-link removal) now runs
      // server-side inside this same request.
      await updateAssetMutation({ id: asset.id, updates: updateData })
      toast.success('Asset updated successfully!')

      onSuccess?.()
    } catch (error) {
      console.error('Error updating asset:', error)
      toast.error('Failed to update asset. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  if (isLoadingAsset) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
          <p className="mt-2 text-muted-foreground">Loading asset details...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Edit className="h-6 w-6" />
            Edit Asset
          </h2>
          <p className="text-muted-foreground">Update asset information and details</p>
        </div>
      </div>

      {Object.keys(errors).length > 0 && (
        <ValidationSummary errors={errors} touched={touched} />
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="basic">Basic Information</TabsTrigger>
          <TabsTrigger value="technical">Technical Details</TabsTrigger>
          <TabsTrigger value="financial">Financial Information</TabsTrigger>
          <TabsTrigger value="personnel">Personnel</TabsTrigger>
          <TabsTrigger value="parts">Parts/BOM</TabsTrigger>
          <TabsTrigger value="additional">Additional Details</TabsTrigger>
        </TabsList>

        <TabsContent value="basic" className="space-y-6">
          <BasicTab
            formData={formData}
            handleInputChange={handleInputChange}
            handleBlur={handleBlur}
            errors={errors}
            touched={touched}
            user={user}
            departments={departments}
            locations={locations}
          />
        </TabsContent>

        <TabsContent value="technical" className="space-y-6">
          <TechnicalTab formData={formData} handleInputChange={handleInputChange} />
        </TabsContent>

        <TabsContent value="financial" className="space-y-6">
          <FinancialTab formData={formData} handleInputChange={handleInputChange} />
        </TabsContent>

        <TabsContent value="personnel" className="space-y-6">
          <PersonnelTab
            formData={formData}
            user={user}
            employees={employees}
            isLoadingEmployees={isLoadingEmployees}
            employeesError={employeesError}
            hasEmployeesError={hasEmployeesError}
            isValidDepartment={isValidDepartment}
            selectedDepartment={selectedDepartment}
            shouldShowEmployeesNotFound={shouldShowEmployeesNotFound}
            showEmployeeDropdowns={showEmployeeDropdowns}
            setShowEmployeeDropdowns={setShowEmployeeDropdowns}
            addPersonnel={addPersonnel}
            removePersonnel={removePersonnel}
            updatePersonnel={updatePersonnel}
            toggleEmployeeDropdown={toggleEmployeeDropdown}
            handleEmployeeSelect={handleEmployeeSelect}
          />
        </TabsContent>

        <TabsContent value="parts" className="space-y-6">
          <PartsBOMTab 
            formData={formData as any}
            onChange={handleInputChange as any}
            errors={errors}
            touched={touched}
            onBlur={handleBlur}
          />
        </TabsContent>

        <TabsContent value="additional" className="space-y-6">
          <AdditionalTab
            formData={formData}
            handleInputChange={handleInputChange}
            addLink={addLink}
            removeLink={removeLink}
            updateLink={updateLink}
          />
        </TabsContent>
      </Tabs>

      {/* Duplication Dialog */}
      <DuplicationDialog
        isOpen={isDuplicationDialogOpen}
        onClose={() => setIsDuplicationDialogOpen(false)}
        onSuccess={handleDuplicationSuccess}
        originalItem={{
          id: asset.id,
          name: formData.assetName || (asset as any).assetName || 'Unknown Asset'
        }}
        moduleType="assets"
        title="Duplicate Asset"
        description={`Create a copy of "${formData.assetName || (asset as any).assetName}" with a new name. All asset data will be copied except unique identifiers.`}
        nameLabel="Asset Name"
        nameField="assetName"
      />
    <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button 
            variant="outline" 
            onClick={() => setIsDuplicationDialogOpen(true)}
            disabled={isLoading}
            className="text-teal-600 border-teal-600 hover:bg-teal-50"
          >
            <Copy className="mr-2 h-4 w-4" />
            Duplicate Asset
          </Button>
          <Button onClick={handleSubmit} disabled={isLoading}>
            {isLoading ? (
              <>
                <Save className="mr-2 h-4 w-4 animate-spin" />
                Updating...
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" />
                Update Asset
              </>
            )}
          </Button>
    </DialogFooter>
    </div>
  )
}