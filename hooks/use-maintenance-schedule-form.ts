"use client";

import { useState, useEffect } from "react";
import { formatDuration } from "@/lib/duration-utils";
import { useMaintenanceStore } from "@/stores/maintenance-store";
import { useCreateSchedule, useUpdateSchedule, useInvalidateMaintenance } from "@/hooks/use-maintenance";
import { useAuthStore } from "@/stores/auth-store";
import { useAssets } from "@/hooks/use-assets";
import { useLocations } from "@/hooks/use-locations";
import { useEmployees } from "@/hooks/use-employees";
import { useDepartments } from "@/hooks/use-departments";
import { useAddChecklistItems } from "@/hooks/use-checklists";
import { toast } from "sonner";
import type { MaintenanceSchedule, MaintenancePart, MaintenanceChecklistItem } from "@/types/maintenance";
import type { AssetDetail } from "@/types/asset";
import { apiClient } from "@/lib/api";

interface UseMaintenanceScheduleFormArgs {
  schedule?: MaintenanceSchedule;
}

export function useMaintenanceScheduleForm({ schedule }: UseMaintenanceScheduleFormArgs) {
  const { setScheduleDialogOpen, isScheduleDialogOpen } = useMaintenanceStore()
  const { mutate: addSchedule } = useCreateSchedule()
  const { mutate: updateSchedule } = useUpdateSchedule()
  const invalidateMaintenance = useInvalidateMaintenance()
  const { mutate: harvestChecklistItems } = useAddChecklistItems()
  const { user } = useAuthStore()
  
  // Determine if user is super admin
  const isSuperAdmin = user?.accessLevel === 'super_admin'
  
  // State for duplication dialog
  const [isDuplicationDialogOpen, setIsDuplicationDialogOpen] = useState(false)
  const [selectedDepartment, setSelectedDepartment] = useState(
    isSuperAdmin ? "" : user?.department || ""
  )

  // State for inspector dropdown
  const [showInspectorDropdown, setShowInspectorDropdown] = useState(false)
  const [isInitializing, setIsInitializing] = useState(false)
  
  // State for assignment dropdowns
  const [openAssignedDepartment, setOpenAssignedDepartment] = useState(false)
  const [openAssignedUsers, setOpenAssignedUsers] = useState(false)

  // State for duration input (separate from form data for better UX)
  const [durationInput, setDurationInput] = useState('')

  type FormData = {
    assetId: string
    department: string
    location: string
    title: "preventive" | "normal" | "routine"
    description: string
    frequency: "daily" | "weekly" | "monthly" | "quarterly" | "half-yearly" | "annually" | "custom"
    customFrequencyDays: number
    startDate: string
    nextDueDate: string
    priority: "low" | "medium" | "high" | "critical"
    estimatedDuration: number | ''
    assignedInspector: string
    isOpenTicket: boolean
    assignedDepartment: string
    assignedUsers: string[]
  }

  const [formData, setFormData] = useState<FormData>({
    assetId: "",
    department: isSuperAdmin ? "" : user?.department || "",
    location: "",
    title: "preventive",
    description: "",
    frequency: "monthly",
    customFrequencyDays: 30,
    startDate: new Date().toISOString().split('T')[0],
    nextDueDate: "",
    priority: "medium",
    estimatedDuration: '',
    assignedInspector: "",
    isOpenTicket: false,
    assignedDepartment: "",
    assignedUsers: [],
  })

  // Fetch data with appropriate filters
  const { data: departmentsData, isLoading: isLoadingDepartments } = useDepartments()
  const { data: assetsData, isLoading: isLoadingAssets } = useAssets({
    department: selectedDepartment || undefined,
    fetchAll: true // Fetch all assets for dropdown
  })
  const { data: locationsData, isLoading: isLoadingLocations } = useLocations({ 
    fetchAll: true // Fetch all locations for dropdown
  })
  const { data: employeesData, isLoading: isLoadingEmployees } = useEmployees({
    department: selectedDepartment || undefined,
    status: 'active',
    fetchAll: true // Fetch all employees for dropdown
  })
  
  // Fetch employees from assigned department for assignment
  const { data: assignedEmployeesData, isLoading: isLoadingAssignedEmployees } = useEmployees({
    department: formData.assignedDepartment || undefined,
    status: 'active',
    fetchAll: true // Fetch all employees for dropdown
  })



  const [parts, setParts] = useState<MaintenancePart[]>([])
  const [checklist, setChecklist] = useState<MaintenanceChecklistItem[]>([])
  const [selectedAssetParts, setSelectedAssetParts] = useState<any[]>([])
  const [partsValidationError, setPartsValidationError] = useState<string>("")
  const [checklistValidationError, setChecklistValidationError] = useState<string>("")
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({})

  // Helper function to decode HTML entities
  const decodeHtmlEntities = (text: string): string => {
    if (!text) return text;
    return text
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");
  };

  // Helper function to derive department for maintenance schedule
  const deriveDepartmentForSchedule = (schedule: any, user: any, assetsData: any): string => {
    

    // 1. If schedule has department, use it (though it's currently missing from API)
    if (schedule.department) {
      return decodeHtmlEntities(schedule.department);
    }

    // 2. Try to derive from asset department (if assets are loaded)
    if (schedule.assetId && assetsData?.data?.assets) {
      const asset = assetsData.data.assets.find((a: any) => a.id === schedule.assetId);
      if (asset?.department) {
        
        return decodeHtmlEntities(asset.department);
      }
    }

    // 3. Fall back to user's department (decoded)
    const userDept = decodeHtmlEntities(user?.department || "");
    
    
    // 4. Try to match user department with available departments
    if (departmentsData?.data?.departments && userDept) {
      const matchingDept = departmentsData.data.departments.find((dept: any) => 
        dept.name.toLowerCase() === userDept.toLowerCase() ||
        dept.name.includes(userDept) ||
        userDept.includes(dept.name)
      );
      if (matchingDept) {
        
        return matchingDept.name;
      }
    }

    // 5. If user department doesn't match available departments, use first available department for super admin
    if (isSuperAdmin && departmentsData?.data?.departments && departmentsData.data.departments.length > 0) {
      const firstDept = departmentsData.data.departments[0]?.name;
      
      return firstDept || userDept;
    }

    // 6. Last resort: return user department as-is
    return userDept;
  };

  // Initialize form with schedule data if editing
  useEffect(() => {
    if (schedule) {
      

      setIsInitializing(true);

      // Convert start date to proper format for date input (YYYY-MM-DD)
      const formatDateForInput = (dateString: string) => {
        if (!dateString) return '';
        try {
          const date = new Date(dateString);
          return date.toISOString().split('T')[0];
        } catch {
          return dateString; // Return as-is if parsing fails
        }
      };

      // Derive department from multiple sources
      const departmentValue = deriveDepartmentForSchedule(schedule, user, assetsData);
      
      setFormData({
        assetId: schedule.assetId,
        department: departmentValue,
        location: schedule.location,
        title: schedule.title as "preventive" | "normal" | "routine",
        description: schedule.description || "",
        frequency: schedule.frequency,
        customFrequencyDays: schedule.customFrequencyDays || 30,
        startDate: formatDateForInput(schedule.startDate),
        nextDueDate: schedule.nextDueDate,
        priority: schedule.priority,
        estimatedDuration: schedule.estimatedDuration,
        assignedInspector: schedule.assignedTechnician || "",
        isOpenTicket: schedule.isOpenTicket || false,
        assignedDepartment: schedule.assignedDepartment || (!(schedule.isOpenTicket ?? false) ? (schedule.department || departmentValue) : ""),
        assignedUsers: schedule.assignedUsers || [],
      })
      
      // Set duration input with formatted value
      setDurationInput(formatDuration(schedule.estimatedDuration, 'short'))
      
      // Extract checklist items from parts (API stores them inside parts)
      const extractedChecklist: any[] = [];
      const partsWithoutChecklist: any[] = [];
      
      if (schedule.parts && schedule.parts.length > 0) {
        schedule.parts.forEach((part: any) => {
          if (part.checklistItems && part.checklistItems.length > 0) {
            // Extract checklist items and add to main checklist
            part.checklistItems.forEach((item: any) => {
              extractedChecklist.push({
                id: item._id || item.id || `item_${Date.now()}_${Math.random()}`,
                description: item.description,
                isRequired: item.isRequired !== false, // Default to true
                status: item.status || 'pending'
              });
            });
            
            // Keep part without checklist items (clean up)
            const cleanPart = { ...part };
            delete cleanPart.checklistItems;
            partsWithoutChecklist.push(cleanPart);
          } else {
            // Part has no checklist items, keep as-is
            partsWithoutChecklist.push(part);
          }
        });
      }
      
      
      
      // Set parts and extracted checklist
      setParts(partsWithoutChecklist)
      setChecklist(extractedChecklist)
      
      // Set selected department FIRST, then let the sync effect handle form data
      setSelectedDepartment(departmentValue)
      
      
      
      setIsInitializing(false);
    } else {
      // Reset form when no schedule (create mode)  
      if (!isInitializing) {
        const userDept = decodeHtmlEntities(user?.department || "");
        setSelectedDepartment(isSuperAdmin ? "" : userDept)
        setDurationInput('') // Reset duration input
      }
    }
  }, [schedule, isSuperAdmin, user?.department])

  // Sync selectedDepartment with formData.department (prevent infinite loop)
  useEffect(() => {
    if (!isInitializing && selectedDepartment && formData.department !== selectedDepartment) {
      
      setFormData(prev => ({ ...prev, department: selectedDepartment }))
    }
  }, [selectedDepartment, isInitializing])

  // Handle department change (for super admin)
  const handleDepartmentChange = (department: string) => {
    
    
    setSelectedDepartment(department)
    
    // Only reset related fields if this is a NEW schedule (not editing)
    // During edit mode, preserve existing values unless they're incompatible
    if (!schedule) {
      // Create mode: Reset dependent fields
      setFormData(prev => ({
        ...prev,
        department,
        assetId: "", // Reset asset selection when department changes
        assignedInspector: "", // Reset inspector selection
      }))
    } else {
      // Edit mode: Only update department, preserve other fields
      setFormData(prev => ({
        ...prev,
        department,
        // Keep existing assetId and assignedInspector unless they become invalid
      }))
    }
    
    setShowInspectorDropdown(false) // Close inspector dropdown
  }

  // Handle asset change
  const handleAssetChange = async (assetId: string) => {
    const selectedAsset = assetsData?.data?.assets.find(asset => asset.id === assetId)
    if (selectedAsset) {
      setFormData(prev => ({
        ...prev,
        assetId,
        location: selectedAsset.location, // Auto-fill location from asset
      }))
      
      // Clear previously selected parts when changing asset
      setParts([])
      
      // Fetch asset details to get parts BOM
      try {
        const assetDetails = await apiClient.get<any>(`/assets/${assetId}`)
        const assetData = assetDetails.data as AssetDetail

        // Set available asset parts for selection
        if (assetData.partsBOM && Array.isArray(assetData.partsBOM) && assetData.partsBOM.length > 0) {
          setSelectedAssetParts(assetData.partsBOM)
        } else {
          // No parts available for this asset
          setSelectedAssetParts([])
        }
      } catch (error) {
        setSelectedAssetParts([])
      }
    } else {
      setSelectedAssetParts([])
    }
  }

  // Helper functions for assignment handling
  const handleAssignedDepartmentChange = (department: string) => {
    setFormData(prev => ({
      ...prev,
      assignedDepartment: department,
      assignedUsers: [] // Clear users when department changes
    }))
  }

  const handleAssignedUsersChange = (users: string[]) => {
    setFormData(prev => ({
      ...prev,
      assignedUsers: users
    }))
  }

  const addPartFromAsset = (assetPart: any) => {
    const timestamp = Date.now()
    const newPart: MaintenancePart = {
      id: `part_${timestamp}`,
      assetPartId: assetPart.id || `asset_part_${timestamp}`,
      partId: `PART_${timestamp}`, // For backend compatibility
      partName: assetPart.name || assetPart.partName || "",
      partSku: assetPart.sku || assetPart.partNumber || "",
      estimatedTime: 30,
      requiresReplacement: false,
      instructions: ""
    }
    setParts([...parts, newPart])
    // Clear validation error when adding a part
    if (partsValidationError && parts.length === 0) {
      setPartsValidationError("")
    }
  }

  const addChecklistItem = () => {
    const newItem: MaintenanceChecklistItem = {
      id: `check_${Date.now()}`,
      description: "",
      isRequired: true,
      status: "pending",
    }
    setChecklist([...checklist, newItem])
    // Clear validation error when adding checklist item
    if (checklistValidationError && checklist.length === 0) {
      setChecklistValidationError("")
    }
  }

  /**
   * Add several items at once, from the department checklist library.
   *
   * The index suffix on the id is load-bearing: `addChecklistItem` above mints `check_${Date.now()}`,
   * and adding five lines in one loop would give all five the SAME id in the same millisecond, which
   * breaks React's reconciliation and makes per-item edits update the wrong row.
   */
  const addChecklistItems = (texts: string[]) => {
    const stamp = Date.now()
    const newItems: MaintenanceChecklistItem[] = texts.map((description, i) => ({
      id: `check_${stamp}_${i}`,
      description,
      isRequired: true,
      status: "pending",
    }))
    if (newItems.length === 0) return
    setChecklist([...checklist, ...newItems])
    if (checklistValidationError) {
      setChecklistValidationError("")
    }
  }

  const updatePart = (index: number, updates: Partial<MaintenancePart>) => {
    const updatedParts = parts.map((part, idx) => 
      idx === index ? { ...part, ...updates } : part
    )
    setParts(updatedParts)
  }

  const removePart = (index: number) => {
    setParts(parts.filter((_, i) => i !== index))
  }

  const updateChecklistItem = (itemIndex: number, updates: Partial<MaintenanceChecklistItem>) => {
    const updatedChecklist = checklist.map((item, idx) => 
      idx === itemIndex ? { ...item, ...updates } : item
    )
    setChecklist(updatedChecklist)
  }

  const removeChecklistItem = (itemIndex: number) => {
    setChecklist(checklist.filter((_, i) => i !== itemIndex))
  }

  const calculateNextDueDate = (frequency: string, startDate: string, customDays?: number) => {
    // Validate startDate
    if (!startDate || startDate.trim() === '') {
      return ''
    }
    
    const date = new Date(startDate)
    
    // Check if the date is valid
    if (isNaN(date.getTime())) {
      return ''
    }
    
    switch (frequency) {
      case "daily": date.setDate(date.getDate() + 1); break
      case "weekly": date.setDate(date.getDate() + 7); break
      case "monthly": date.setMonth(date.getMonth() + 1); break
      case "quarterly": date.setMonth(date.getMonth() + 3); break
      case "half-yearly": date.setMonth(date.getMonth() + 6); break
      case "annually": date.setFullYear(date.getFullYear() + 1); break
      case "custom": date.setDate(date.getDate() + (customDays || 30)); break
    }
    return date.toISOString().split('T')[0]
  }

  useEffect(() => {
    const nextDue = calculateNextDueDate(formData.frequency, formData.startDate, formData.customFrequencyDays)
    setFormData(prev => ({ ...prev, nextDueDate: nextDue }))
  }, [formData.frequency, formData.startDate, formData.customFrequencyDays])

  // Validation function for checklist
  const validateChecklist = (): boolean => {
    // Check if at least one checklist item exists
    if (checklist.length === 0) {
      setChecklistValidationError("At least one checklist item is required for maintenance schedule")
      return false
    }

    // Check if all checklist items have descriptions
    for (let i = 0; i < checklist.length; i++) {
      const item = checklist[i]
      if (!item.description.trim()) {
        setChecklistValidationError(`Checklist item ${i + 1} must have a description`)
        return false
      }
    }

    setChecklistValidationError("")
    return true
  }

  const validateForm = (): Record<string, string> => {
    const errors: Record<string, string> = {}
    
    // Required field validations
    if (!formData.assetId) {
      errors.assetId = "Asset is required"
    }
    
    // Validate department - check both selectedDepartment and formData.department
    // Also consider decoded user department as a valid fallback
    const hasValidDepartment = selectedDepartment || 
                              formData.department || 
                              (user?.department && decodeHtmlEntities(user.department));
    if (!hasValidDepartment) {
      errors.department = "Department is required"
    }
    
    if (!formData.location) {
      errors.location = "Location is required"
    }
    
    if (!formData.title) {
      errors.title = "Maintenance title is required"
    }
    
    if (!formData.frequency) {
      errors.frequency = "Frequency is required"
    }
    
    if (!formData.startDate) {
      errors.startDate = "Start date is required"
    }
    
    if (!formData.priority) {
      errors.priority = "Priority is required"
    }
    
    if (formData.estimatedDuration === '' || formData.estimatedDuration === null) {
      errors.estimatedDuration = "Estimated duration is required"
    } else if (formData.estimatedDuration < 0.5) {
      errors.estimatedDuration = "Duration must be at least 0.5 hours"
    }
    
    if (!formData.assignedInspector) {
      errors.assignedInspector = "Assigned inspector is required"
    }
    
    setValidationErrors(errors)
    return errors
  }

  /** Field keys mapped to the labels the user actually sees, so a toast can name them. */
  const FIELD_LABELS: Record<string, string> = {
    title: 'Title',
    assetId: 'Asset',
    assetType: 'Asset type',
    location: 'Location',
    frequency: 'Frequency',
    startDate: 'Start date',
    priority: 'Priority',
    estimatedDuration: 'Estimated duration',
    assignedInspector: 'Assigned inspector',
    department: 'Department',
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    
    // Clear previous validation errors
    setValidationErrors({})
    
    // Validate form fields
    //
    // A failure used to `return` in silence: the inline messages render near the TOP of a long
    // form, several hundred pixels above the button that was just clicked, so submitting with a
    // required field empty produced no toast, no request and no visible change whatsoever. The user
    // could only conclude the button was broken. Name the fields and scroll the first one into view.
    const errors = validateForm()
    if (Object.keys(errors).length > 0) {
      const names = Object.keys(errors).map((k) => FIELD_LABELS[k] ?? k)
      toast.error('Cannot save this schedule yet', {
        description:
          names.length === 1
            ? `${names[0]} is required.`
            : `Please complete: ${names.join(', ')}.`,
      })
      if (typeof document !== 'undefined') {
        const firstKey = Object.keys(errors)[0]
        document
          .querySelector(`[name="${firstKey}"], #${firstKey}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
      return
    }

    // Validate checklist items (mandatory)
    if (!validateChecklist()) {
      toast.error('Cannot save this schedule yet', {
        description: 'The checklist needs at least one item, and every item needs a description.',
      })
      return
    }
    
    // Get selected asset details for additional fields
    const selectedAsset = assetsData?.data?.assets.find(asset => asset.id === formData.assetId)
    
    // Ensure location is set - use asset location if form location is empty
    const finalLocation = formData.location || selectedAsset?.location || "Not specified"
    
    const scheduleData = {
      ...formData,
      // Convert empty estimatedDuration to default value
      estimatedDuration: formData.estimatedDuration === '' ? 2 : formData.estimatedDuration,
      location: finalLocation, // Ensure location is always set
      // Include asset details for backward compatibility
      assetName: selectedAsset?.name || "",
      assetTag: selectedAsset?.assetTag || "",
      assetType: selectedAsset?.type || "",
      // Map assignedInspector to assignedTechnician for API compatibility
      assignedTechnician: formData.assignedInspector,
      // Include new assignment fields (with safe defaults)
      isOpenTicket: formData.isOpenTicket || false,
      assignedDepartment: formData.assignedDepartment || "",
      assignedUsers: formData.assignedUsers || [],
      // Use the selected department (either from selectedDepartment or formData.department)
      department: selectedDepartment || formData.department,
      status: "active" as const,
      createdBy: user?.email || "admin",
      parts,
      checklist,
    }

    // Closing and resetting happens ONLY after the mutation succeeds. This used to run immediately
    // after firing it, so a 400 or 500 closed the dialog and wiped everything the user had typed
    // while looking exactly like success — the schedule was never created and nothing said so.
    // React Query's per-call callbacks run in addition to the hook's own, so the shared cache
    // invalidation in `use-maintenance.ts` still happens.
    const closeAndReset = () => {
      // Harvest what was typed into the department checklist library, so the next schedule can pick
      // it instead of retyping it. Runs only on success, and reads `checklist` before the reset
      // below clears it.
      //
      // ponytail: fire-and-forget — `mutate` resolves into the mutation's own error state, so a
      // library failure can never fail or delay a schedule that already saved. If this ever has to
      // be reliable, it moves server-side into the schedule create path.
      harvestChecklistItems({
        module: 'maintenance',
        department: scheduleData.department,
        items: checklist.map((item) => item.description),
      })

      setScheduleDialogOpen(false)

      setFormData({
        assetId: "",
        department: isSuperAdmin ? "" : user?.department || "",
        location: "",
        title: "preventive",
        description: "",
        frequency: "monthly",
        customFrequencyDays: 30,
        startDate: new Date().toISOString().split('T')[0],
        nextDueDate: "",
        priority: "medium",
        estimatedDuration: '',
        assignedInspector: "",
        isOpenTicket: false,
        assignedDepartment: "",
        assignedUsers: [],
      })
      setParts([])
      setChecklist([])
      setSelectedAssetParts([])
      setSelectedDepartment(isSuperAdmin ? "" : user?.department || "")
      setShowInspectorDropdown(false)
    }

    // Keep the dialog open and the data intact so the user can correct and retry.
    const reportFailure = (error: any) => {
      toast.error(
        error?.message
          ? `Could not save the schedule: ${error.message}`
          : 'Could not save the schedule. Your changes are still here — please try again.'
      )
    }

    if (schedule) {
      updateSchedule(
        { id: schedule.id, updates: scheduleData },
        { onSuccess: closeAndReset, onError: reportFailure }
      )
    } else {
      addSchedule(scheduleData, { onSuccess: closeAndReset, onError: reportFailure })
    }
  }

  const handleDuplicationSuccess = async (newScheduleData: any) => {
    
    const newScheduleName = newScheduleData.newSchedule?.title || newScheduleData.title || 'Unknown Schedule';
    toast.success(`Maintenance Schedule "${newScheduleName}" created successfully!`);
    
    // Close the duplication dialog
    setIsDuplicationDialogOpen(false);
    
    // One invalidation refreshes schedules, records and stats together.
    try {
      invalidateMaintenance();
    } catch (error) {
      
      toast.error('Duplication successful, but failed to refresh data. Please refresh the page.');
    }
  }

  return {
    isScheduleDialogOpen, setScheduleDialogOpen,
    setPartsValidationError, setChecklistValidationError,
    validationErrors, setValidationErrors,
    handleSubmit,
    isSuperAdmin,
    selectedDepartment,
    handleDepartmentChange,
    departmentsData, isLoadingDepartments,
    formData, setFormData,
    decodeHtmlEntities,
    user,
    handleAssetChange,
    isLoadingAssets, assetsData,
    durationInput, setDurationInput,
    isLoadingLocations, locationsData,
    showInspectorDropdown, setShowInspectorDropdown,
    employeesData,
    openAssignedDepartment, setOpenAssignedDepartment,
    openAssignedUsers, setOpenAssignedUsers,
    assignedEmployeesData, isLoadingAssignedEmployees,
    handleAssignedDepartmentChange, handleAssignedUsersChange,
    selectedAssetParts,
    parts, setParts,
    addPartFromAsset, updatePart, removePart,
    checklist, checklistValidationError,
    addChecklistItem, addChecklistItems, updateChecklistItem, removeChecklistItem,
    // The department the SCHEDULE belongs to, which is what the checklist library is keyed on. For a
    // super admin this is the one they picked in the form, not their own.
    scheduleDepartment: selectedDepartment || formData.department,
    isDuplicationDialogOpen, setIsDuplicationDialogOpen,
    handleDuplicationSuccess,
  };
}
