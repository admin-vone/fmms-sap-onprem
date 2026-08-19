"use client"

import { useEffect, useState, useMemo } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Plus } from "lucide-react"
import { useAuthStore } from "@/stores/auth-store"
import { PageLayout, PageHeader, PageContent } from "@/components/page-layout"
import { useDebounce } from "@/hooks/use-debounce"
import { useCommonQuery, useAllPagesQuery, useCreateMutation, useUpdateMutation, useDeleteMutation } from "@/hooks/use-query"
import { useDepartments } from "@/hooks/use-departments"
import { useEmployees } from "@/hooks/use-employees"
import { useLocations } from "@/hooks/use-locations"
import type { ShiftDetail } from "@/types/shift-detail"
import { ShiftStatsWidget } from "@/components/shift-details/shift-stats-widget"
import { ShiftDetailsReport } from "@/components/shift-details/shift-details-report"
import { ShiftDetailFormDialog } from "@/components/shift-details/shift-detail-form-dialog"
import { ShiftDetailsFilters } from "@/components/shift-details/shift-details-filters"
import { ShiftDetailsTable } from "@/components/shift-details/shift-details-table"
import { FileText } from "lucide-react"
import { 
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import { apiClient, ApiError } from "@/lib/api"
import { useConfirm } from "@/components/common/confirm-dialog"
import { toast } from "sonner"
import { TablePagination } from "@/components/common/table-pagination"

// Remove hardcoded departments - will use API data instead
const SHIFT_TYPES = [
  { value: "day", label: "Day Shift" },
  { value: "night", label: "Night Shift" },
  { value: "rotating", label: "Rotating Shift" },
  { value: "on-call", label: "On-Call" },
]
const WORK_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

export default function ShiftDetailsPage() {
  const { confirm, dialog } = useConfirm()
  const router = useRouter()
  const { user } = useAuthStore()
  const isSuperAdmin = user?.accessLevel === 'super_admin'
  const canManageShiftDetails = user?.accessLevel === 'super_admin' || user?.accessLevel === 'department_admin'

  // Pagination and filtering state
  const [currentPage, setCurrentPage] = useState(1)
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedStatus, setSelectedStatus] = useState<string>("all")
  const [selectedDepartment, setSelectedDepartment] = useState<string>("all")
  const [selectedShiftType, setSelectedShiftType] = useState<string>("all")
  const [selectedLocation, setSelectedLocation] = useState<string>("all")
  const [showFilters, setShowFilters] = useState(false)
  
  // Debounce search term to avoid too many API calls
  const debouncedSearchTerm = useDebounce(searchTerm, 500)

  // Build query parameters for API with pagination and filtering
  const queryParams = useMemo(() => {
    const params = new URLSearchParams()
    
    // Pagination
    params.append('page', currentPage.toString())
    params.append('limit', '10') // Items per page
    
    // Search
    if (debouncedSearchTerm.trim()) {
      params.append('search', debouncedSearchTerm.trim())
    }
    
    // Filters
    if (selectedStatus !== "all") {
      params.append('status', selectedStatus)
    }
    
    if (selectedDepartment !== "all") {
      params.append('department', selectedDepartment)
    }
    
    if (selectedShiftType !== "all") {
      params.append('shiftType', selectedShiftType)
    }
    
    if (selectedLocation !== "all") {
      params.append('location', selectedLocation)
    }
    
    // For non-super admins, enforce department filtering
    if (!isSuperAdmin && user?.department) {
      params.append('department', user.department)
    }
    
    // Sorting
    params.append('sortBy', 'employeeName')
    params.append('sortOrder', 'asc')
    
    return params.toString()
  }, [currentPage, debouncedSearchTerm, selectedStatus, selectedDepartment, selectedShiftType, selectedLocation, isSuperAdmin, user?.department])

  const { data: shiftDetailsData, isLoading, error } = useCommonQuery<{
    success: boolean;
    data: {
      shiftDetails: ShiftDetail[];
      pagination: {
        currentPage: number;
        totalPages: number;
        totalCount: number;
        hasNext: boolean;
        hasPrevious: boolean;
      };
    };
    message: string;
  }>(
    ['shift-details', 'list', queryParams],
    `/shift-details?${queryParams}`
  )

  // Local state for UI
  const [isDialogOpen, setDialogOpen] = useState(false)
  const [selectedShiftDetail, setSelectedShiftDetail] = useState<ShiftDetail | null>(null)
  
  // Shift details report dialog state
  const [shiftReportDialogOpen, setShiftReportDialogOpen] = useState(false)



  // Form state
  const [formSelectedDepartment, setFormSelectedDepartment] = useState("")
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("")
  const [employeeName, setEmployeeName] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [department, setDepartment] = useState("")
  const [shiftType, setShiftType] = useState<"day" | "night" | "rotating" | "on-call">("day")
  const [shiftStartTime, setShiftStartTime] = useState("")
  const [shiftEndTime, setShiftEndTime] = useState("")
  const [workDays, setWorkDays] = useState<string[]>([])
  const [supervisor, setSupervisor] = useState("")
  const [location, setLocation] = useState("")
  const [status, setStatus] = useState<"active" | "inactive" | "on-leave">("active")
  const [joinDate, setJoinDate] = useState("")
  const [showEmployeeDropdown, setShowEmployeeDropdown] = useState(false)

  // Fetch departments for super_admin users
  const { data: departmentsData } = useDepartments()
  const departments = departmentsData?.data?.departments || []

  // Fetch locations for location dropdown
  const { data: locationsData } = useLocations({ 
    fetchAll: true // Fetch all locations for dropdown
  })
  const locations = locationsData?.data?.locations || []

  // Auto-select department for non-super_admin users
  useEffect(() => {
    if (!isSuperAdmin && user?.department) {
      setFormSelectedDepartment(user.department)
      setDepartment(user.department)
    }
  }, [isSuperAdmin, user?.department])
  
  // Handle department selection for super_admin (moved from later in file)
  const handleDepartmentChange = (dept: string) => {
    setFormSelectedDepartment(dept)
    setDepartment(dept)
    // Reset employee selection when department changes
    setSelectedEmployeeId("")
    setEmployeeName("")
    setEmail("")
    setPhone("")
  }

  // Fetch employees for form dropdown (every employee — the query below pages through)
  const employeeQueryParams = useMemo(() => {
    const params = new URLSearchParams()

    // Determine which department to fetch employees for
    const targetDepartment = isSuperAdmin ? formSelectedDepartment : user?.department
    
    if (targetDepartment) {
      params.append('department', targetDepartment)
    }
    
    return params.toString()
  }, [isSuperAdmin, formSelectedDepartment, user?.department])

  const { data: formEmployeesData } = useAllPagesQuery<{
    success: boolean;
    data: {
      employees: any[];
      pagination: any;
    };
    message: string;
  }>(
    ['employees', 'form', formSelectedDepartment || '', user?.department || ''],
    `/employees${employeeQueryParams ? `?${employeeQueryParams}` : ''}`,
    'employees',
    {
      enabled: (isSuperAdmin && !!formSelectedDepartment) || (!isSuperAdmin && !!user?.department),
      staleTime: 2 * 60 * 1000, // 2 minutes
    }
  )
  
  const employees = formEmployeesData?.data?.employees || []

  // React Query mutations with automatic invalidation
  const createMutation = useCreateMutation<
    { success: boolean; data: ShiftDetail; message: string },
    Omit<ShiftDetail, 'id'>
  >(
    '/shift-details',
    [['shift-details', 'list'], ['shift-details', 'stats']],
    {
      onSuccess: (data) => {
        setDialogOpen(false)
        setSelectedShiftDetail(null)
        
        // Check if employeeId was auto-generated (different from what was submitted)
        if (data?.data?.employeeId && String(data.data.employeeId) !== String(selectedEmployeeId)) {
          toast.success("Shift Detail Created")
        }
      },
      onError: (error: any) => {
        console.error('Error creating shift detail:', error)
        
        // Handle duplicate shift detail error (409 or 400 with specific message)
        if (error.status === 409 || (error.status === 400 && error.message?.includes('already associated'))) {
          const errorMessage = error.message || 'Shift detail already exists for this employee. Please edit the existing shift detail instead of creating a new one.'
          
          // Extract existing employee info if available
          const existingEmployee = error.existingShiftDetail?.employeeName || 'an existing employee'
          const existingDepartment = error.existingShiftDetail?.department || 'another department'
          
          toast.error("Duplicate Shift Detail", { description: `${errorMessage}${error.existingShiftDetail ? ` The email is currently assigned to ${existingEmployee} in ${existingDepartment}. Please search for "${existingEmployee}" and edit their existing shift detail instead.` : ''}` })
        } else {
          // For other errors, show the specific error message if available
          const errorMessage = error.message || "Failed to create shift detail. Please try again."
          toast.error("Error", { description: errorMessage })
        }
      }
    }
  )

  const updateMutation = useUpdateMutation<
    { success: boolean; data: ShiftDetail; message: string },
    Partial<ShiftDetail>
  >(
    (id) => `/shift-details/${id}`,
    [['shift-details', 'list'], ['shift-details', 'stats']],
    {
      onSuccess: () => {
        setDialogOpen(false)
        setSelectedShiftDetail(null)
        toast.success("Success", { description: "Shift detail updated successfully." })
      },
      onError: (error: any) => {
        console.error('Error updating shift detail:', error)
        const errorMessage = error.message || "Failed to update shift detail. Please try again."
        toast.error("Error", { description: errorMessage })
      }
    }
  )

  const deleteMutation = useDeleteMutation(
    (id) => `/shift-details/${id}`,
    [['shift-details', 'list'], ['shift-details', 'stats']],
    {
      onSuccess: () => {
        toast.success("Success", { description: "Shift detail deleted successfully." })
      },
      onError: (error: any) => {
        console.error('Error deleting shift detail:', error)
        const errorMessage = error.message || "Failed to delete shift detail. Please try again."
        toast.error("Error", { description: errorMessage })
      }
    }
  )

  // Extract shift details and pagination from API response
  const shiftDetails = shiftDetailsData?.data?.shiftDetails || []
  const pagination = shiftDetailsData?.data?.pagination
  


  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [debouncedSearchTerm, selectedStatus, selectedDepartment, selectedShiftType, selectedLocation])

  // Clear all filters
  const clearFilters = () => {
    setSearchTerm("")
    setSelectedStatus("all")
    setSelectedDepartment("all")
    setSelectedShiftType("all")
    setSelectedLocation("all")
    setCurrentPage(1)
  }

  // Check if any filters are active
  const hasActiveFilters = searchTerm || selectedStatus !== "all" || selectedDepartment !== "all" || selectedShiftType !== "all" || selectedLocation !== "all"

  // Get unique values for filter options
  const uniqueLocations = Array.from(new Set(shiftDetails.map(shift => shift.location))).filter(Boolean)

  useEffect(() => {
    if (selectedShiftDetail) {
      setFormSelectedDepartment(selectedShiftDetail.department)
      setSelectedEmployeeId(selectedShiftDetail.employeeId.toString())
      setEmployeeName(selectedShiftDetail.employeeName)
      setEmail(selectedShiftDetail.email)
      setPhone(selectedShiftDetail.phone)
      setDepartment(selectedShiftDetail.department)
      setShiftType(selectedShiftDetail.shiftType)
      setShiftStartTime(selectedShiftDetail.shiftStartTime)
      setShiftEndTime(selectedShiftDetail.shiftEndTime)
      setWorkDays(selectedShiftDetail.workDays)
      setSupervisor(selectedShiftDetail.supervisor)
      setLocation(selectedShiftDetail.location)
      setStatus(selectedShiftDetail.status)
      setJoinDate(selectedShiftDetail.joinDate)
    } else {
      // Reset form for adding new
      resetForm()
    }
  }, [selectedShiftDetail, isDialogOpen])

  const resetForm = () => {
    // Only reset department selection if super_admin, otherwise keep user's department
    if (isSuperAdmin) {
      setFormSelectedDepartment("")
    }
    setSelectedEmployeeId("")
    setEmployeeName("")
    setEmail("")
    setPhone("")
    setDepartment(isSuperAdmin ? "" : user?.department || "")
    handleShiftTypeChange("day") // This will set shift type and auto-fill times
    setWorkDays([])
    setSupervisor("")
    setLocation("")
    setStatus("active")
    setJoinDate("")
  }



  // Handle employee selection
  const handleEmployeeChange = (employeeId: string) => {
    setSelectedEmployeeId(employeeId)
    const selectedEmployee = employees.find(emp => emp.employeeId === employeeId || emp.id === employeeId)
    if (selectedEmployee) {
      setEmployeeName(selectedEmployee.name)
      setEmail(selectedEmployee.email)
      setPhone(selectedEmployee.phone)
      setDepartment(selectedEmployee.department)
      
      // Auto-map supervisor based on role hierarchy
      const supervisorName = determineSupervisor(selectedEmployee, employees)
      setSupervisor(supervisorName)
    }
  }

  // Handle shift type change with automatic time filling
  const handleShiftTypeChange = (value: "day" | "night" | "rotating" | "on-call") => {
    setShiftType(value)
    
    // Auto-fill time ranges based on shift type
    if (value === "day") {
      setShiftStartTime("09:00") // 9:00 AM
      setShiftEndTime("18:00")   // 6:00 PM
    } else if (value === "night") {
      setShiftStartTime("21:00") // 9:00 PM
      setShiftEndTime("06:00")   // 6:00 AM
    } else if (value === "rotating") {
      // For rotating shifts, set a default but allow user to customize
      setShiftStartTime("08:00") // 8:00 AM
      setShiftEndTime("16:00")   // 4:00 PM
    } else if (value === "on-call") {
      // For on-call, set 24-hour availability
      setShiftStartTime("00:00") // 12:00 AM
      setShiftEndTime("23:59")   // 11:59 PM
    }
  }

  // Function to determine supervisor based on employee role and department
  const determineSupervisor = (employee: any, allEmployees: any[]) => {
    const employeeRole = employee.role?.toLowerCase() || ""
    const employeeDepartment = employee.department

    // If the selected employee is a department head/manager/supervisor, no supervisor needed
    if (employeeRole.includes("head") || 
        employeeRole.includes("manager") || 
        employeeRole.includes("supervisor") ||
        employee.accessLevel === "department_admin") {
      return ""
    }

    // For normal users and team leads, find the department head/manager
    const departmentHead = allEmployees.find(emp => 
      emp.department === employeeDepartment && 
      emp.employeeId !== employee.employeeId && // Don't assign self as supervisor
      (emp.role?.toLowerCase().includes("head") || 
       emp.role?.toLowerCase().includes("manager") ||
       emp.accessLevel === "department_admin")
    )

    return departmentHead ? departmentHead.name : ""
  }

  const handleSubmit = async () => {
    if (!employeeName || !email || !phone || !department || !shiftStartTime || !shiftEndTime) {
      toast.error("Validation Error", { description: "Please fill in all required fields." })
      return
    }

    const shiftDetailData = {
      employeeId: selectedEmployeeId ? (isNaN(parseInt(selectedEmployeeId)) ? Date.now() : parseInt(selectedEmployeeId)) : (selectedShiftDetail?.employeeId || Date.now()),
      employeeName,
      email,
      phone,
      department,
      role: "", // Remove role requirement, send empty string
      shiftType,
      shiftStartTime,
      shiftEndTime,
      workDays,
      supervisor,
      location,
      status,
      joinDate,
    }

    if (selectedShiftDetail) {
      updateMutation.mutate({ id: selectedShiftDetail.id, ...shiftDetailData })
    } else {
      createMutation.mutate(shiftDetailData)
    }
  }

  const handleOpenDialog = (shiftDetail: ShiftDetail | null = null) => {
    setSelectedShiftDetail(shiftDetail)
    setDialogOpen(true)
  }

  const handleDialogClose = (open: boolean) => {
    if (!open) {
      setSelectedShiftDetail(null)
    }
    setDialogOpen(open)
  }

  // Handle employee name click to route to employee details
  const handleEmployeeNameClick = async (shift: ShiftDetail) => {
    // Use multiple strategies to find employee - prioritize employeeId, then email, then shift record ID
    let employeeIdentifier: string | null = null;
    
    // Strategy 1: Use employeeId if it exists and is meaningful
    if (shift.employeeId && shift.employeeId.toString() !== "0" && shift.employeeId.toString() !== "") {
      employeeIdentifier = shift.employeeId.toString();
    }
    // Strategy 2: Use email as identifier 
    else if (shift.email) {
      employeeIdentifier = shift.email;
    }
    // Strategy 3: Use shift record ID as fallback
    else if (shift.id) {
      employeeIdentifier = shift.id.toString();
    }
    
    if (!employeeIdentifier) {
      toast.error("Error", { description: "Unable to navigate to employee details. No valid identifier found." })
      return
    }

    // Check if this employee exists in the actual employee database
    try {
      // Try to fetch the employee first to verify they exist
      await apiClient.get(`/employees/${employeeIdentifier}`)

      // Employee exists, route normally
      router.push(`/employees/${employeeIdentifier}`)
    } catch (error) {
      // A 404 is an expected answer here, not a failure: the shift row has no employee record.
      if (error instanceof ApiError && error.status === 404) {
        // Employee not found in main database, but we have shift data
        // Show a more detailed information dialog instead of routing
        toast.success("Employee Profile Not Found", { description: `${shift.employeeName} has shift details but no complete employee profile. Contact admin to create a full employee record.` })

        // Show shift details in the edit dialog instead
        toast.success("Shift Details", { description: `${shift.employeeName} - ${shift.shiftType} shift (${shift.shiftStartTime} - ${shift.shiftEndTime})` })
        return
      }

      console.error('Error checking employee existence:', error)
      toast.error("Error", { description: "Unable to verify employee details. Please try again." })
    }
  }

  // Handle shift report generation
  const handleGenerateReport = () => {
    if (!canManageShiftDetails) {
      toast.error("Access Denied", { description: "Only super administrators and department administrators can generate shift reports." })
      return
    }
    setShiftReportDialogOpen(true)
  }

  const handleWorkDayToggle = (day: string) => {
    setWorkDays(prev => 
      prev.includes(day) 
        ? prev.filter(d => d !== day)
        : [...prev, day]
    )
  }

  const getShiftTypeColor = (type: string) => {
    switch (type) {
      case "day":
        return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-100"
      case "night":
        return "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-100"
      case "rotating":
        return "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-100"
      case "on-call":
        return "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-100"
      default:
        return "bg-gray-100 text-foreground dark:bg-gray-900 dark:text-gray-100"
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active":
        return "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100"
      case "inactive":
        return "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-100"
      case "on-leave":
        return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-100"
      default:
        return "bg-gray-100 text-foreground dark:bg-gray-900 dark:text-gray-100"
    }
  }

  const formatTime = (time: string) => {
    if (!time) return ""
    const [hours, minutes] = time.split(":")
    const hour = parseInt(hours)
    const ampm = hour >= 12 ? "PM" : "AM"
    const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour
    return `${displayHour}:${minutes} ${ampm}`
  }

  // Handle loading and error states
  if (isLoading) {
    return (
      <div className="space-y-3 animate-fade-in px-6 py-0">
        {/* Skeleton Loader */}
        <div className="animate-pulse">
          <div className="h-8 bg-muted rounded w-64 mb-2"></div>
          <div className="h-4 bg-muted rounded w-96"></div>
        </div>
        <div className="animate-pulse">
          <div className="h-10 bg-muted rounded w-full"></div>
        </div>
        <div className="border rounded-lg">
          <div className="animate-pulse p-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex space-x-4 py-4 border-b border-muted last:border-b-0">
                <div className="h-4 bg-muted rounded flex-1"></div>
                <div className="h-4 bg-muted rounded flex-1"></div>
                <div className="h-4 bg-muted rounded flex-1"></div>
                <div className="h-4 bg-muted rounded w-20"></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-3 animate-fade-in px-6 py-0">
        <div className="text-center py-8">
          <p className="text-red-600 mb-4">Error loading shift details: {error.message}</p>
          <Button onClick={() => window.location.reload()}>Retry</Button>
        </div>
      </div>
    )
  }

  return (
    <PageLayout>
      <PageHeader>
        <div className="flex mt-4 justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Shift Details</h1>
          <p className="text-muted-foreground">
            {canManageShiftDetails ? "Manage employee shift schedules and assignments" : "View employee shift schedules and contact information"}
          </p>
        </div>
        {canManageShiftDetails && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleGenerateReport}>
              <FileText className="mr-2 h-4 w-4" />
              Generate Report
            </Button>
            <Button onClick={() => handleOpenDialog()}>
              <Plus className="mr-2 h-4 w-4" />
              Add Shift Detail
            </Button>
          </div>
        )}
        </div>
      </PageHeader>

      <PageContent>
      <div className="space-y-3">
      {/* Shift Statistics Widget */}
      <ShiftStatsWidget className="mb-6" />

      {canManageShiftDetails && (
        <ShiftDetailFormDialog
          isDialogOpen={isDialogOpen}
          handleDialogClose={handleDialogClose}
          selectedShiftDetail={selectedShiftDetail}
          isSuperAdmin={isSuperAdmin}
          formSelectedDepartment={formSelectedDepartment}
          handleDepartmentChange={handleDepartmentChange}
          departments={departments}
          employeeName={employeeName}
          showEmployeeDropdown={showEmployeeDropdown}
          setShowEmployeeDropdown={setShowEmployeeDropdown}
          employees={employees}
          handleEmployeeChange={handleEmployeeChange}
          selectedEmployeeId={selectedEmployeeId}
          email={email}
          phone={phone}
          department={department}
          user={user}
          location={location}
          setLocation={setLocation}
          locations={locations}
          supervisor={supervisor}
          setSupervisor={setSupervisor}
          shiftType={shiftType}
          handleShiftTypeChange={handleShiftTypeChange}
          shiftStartTime={shiftStartTime}
          setShiftStartTime={setShiftStartTime}
          shiftEndTime={shiftEndTime}
          setShiftEndTime={setShiftEndTime}
          workDays={workDays}
          handleWorkDayToggle={handleWorkDayToggle}
          joinDate={joinDate}
          setJoinDate={setJoinDate}
          status={status}
          setStatus={setStatus}
          handleSubmit={handleSubmit}
          createMutation={createMutation}
          updateMutation={updateMutation}
          SHIFT_TYPES={SHIFT_TYPES}
          WORK_DAYS={WORK_DAYS}
        />
      )}

      {/* Search and Filters */}
      <ShiftDetailsFilters
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        showFilters={showFilters}
        setShowFilters={setShowFilters}
        hasActiveFilters={hasActiveFilters}
        clearFilters={clearFilters}
        selectedStatus={selectedStatus}
        setSelectedStatus={setSelectedStatus}
        selectedDepartment={selectedDepartment}
        setSelectedDepartment={setSelectedDepartment}
        selectedShiftType={selectedShiftType}
        setSelectedShiftType={setSelectedShiftType}
        selectedLocation={selectedLocation}
        isSuperAdmin={isSuperAdmin}
        user={user}
        departments={departments}
        SHIFT_TYPES={SHIFT_TYPES}
      />

      {/* Results Summary + Table */}
      <ShiftDetailsTable
        pagination={pagination}
        hasActiveFilters={hasActiveFilters}
        shiftDetails={shiftDetails}
        canManageShiftDetails={canManageShiftDetails}
        isLoading={isLoading}
        handleEmployeeNameClick={handleEmployeeNameClick}
        getShiftTypeColor={getShiftTypeColor}
        getStatusColor={getStatusColor}
        formatTime={formatTime}
        handleOpenDialog={handleOpenDialog}
        deleteMutation={deleteMutation}
        confirm={confirm}
      />

      {/* Pagination — was one link per page, unbounded. Now a 5-page window. */}
      {pagination && (
        <TablePagination
          className="mt-6"
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          hasPrevious={pagination.hasPrevious}
          hasNext={pagination.hasNext}
          onPageChange={setCurrentPage}
        />
      )}
      


      {/* Shift Details Report Dialog - Admin Only */}
      {canManageShiftDetails && (
        <ShiftDetailsReport
          shiftDetails={shiftDetails || []}
          isOpen={shiftReportDialogOpen}
          onClose={() => setShiftReportDialogOpen(false)}
          filters={{
            department: selectedDepartment !== 'all' ? selectedDepartment : undefined,
            shiftType: selectedShiftType !== 'all' ? selectedShiftType : undefined,
            location: selectedLocation !== 'all' ? selectedLocation : undefined,
            status: selectedStatus !== 'all' ? selectedStatus : undefined
          }}
        />
      )}
      {dialog}
      </div>
      </PageContent>
    </PageLayout>
  )
} 