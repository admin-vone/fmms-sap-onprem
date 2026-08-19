"use client"

import dynamic from 'next/dynamic'
import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { PageLayout, PageHeader, PageContent } from "@/components/page-layout"
import { FilterBar } from "@/components/common/filter-bar"
import { Label } from "@/components/ui/label"
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "@/components/ui/pagination"
// Lazy: opened on user action, so it must not sit in this route's first-load bundle.
const TicketCreationForm = dynamic(() => import("@/components/ticket-creation-form").then(m => m.TicketCreationForm), { ssr: false })
import { TicketsOverallReport } from "@/components/ticket/tickets-overall-report"
import { generateIndividualTicketReport } from "@/components/ticket/ticket-individual-report"
import { TicketListTable } from "@/components/ticket-list-table"
import { TicketRecordsTable } from "@/components/ticket-records-table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Plus, Search, Filter, FileText, Shield, BarChart3, ChevronDown } from "lucide-react"
import { toast } from "sonner"
import type { Ticket, TicketFilters } from "@/types/ticket"
import { useAuthStore } from "@/stores/auth-store"
import { useDepartments } from "@/hooks/use-departments"
import { ticketsApi } from "@/lib/tickets-api"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { useIsMobile } from "@/hooks/use-mobile"
import { useConfirm } from "@/components/common/confirm-dialog"
import { useReportData, toReportParams } from "@/hooks/use-report-data"

export default function TicketsPage() {
  const { confirm, dialog } = useConfirm()
  const router = useRouter()  // Issue 13 Fix: Next.js router instead of window.location.href

  const [tickets, setTickets] = useState<Ticket[]>([])
  const [filteredTickets, setFilteredTickets] = useState<Ticket[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [priorityFilter, setPriorityFilter] = useState("all")
  const [departmentFilter, setDepartmentFilter] = useState("all")
  const [reportTypeFilter, setReportTypeFilter] = useState("all")
  const [durationTypeFilter, setDurationTypeFilter] = useState("all")
  const [startDateFilter, setStartDateFilter] = useState("")
  const [endDateFilter, setEndDateFilter] = useState("")
  const [showOpenTickets, setShowOpenTickets] = useState(false)
  const [activeTab, setActiveTab] = useState("activities")
  const [verifyDialogOpen, setVerifyDialogOpen] = useState(false)
  const [ticketToVerify, setTicketToVerify] = useState<Ticket | null>(null)
  const [adminNotes, setAdminNotes] = useState('')
  const [isOverallReportOpen, setIsOverallReportOpen] = useState(false)
  
  const isMobile = useIsMobile()
  const [isFiltersOpen, setIsFiltersOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 768
    }
    return true
  })
  
  useEffect(() => {
    setIsFiltersOpen(!isMobile)
  }, [isMobile])
  
  // Activities tab pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [hasNext, setHasNext] = useState(false)
  const [hasPrevious, setHasPrevious] = useState(false)

  // Issue 11 Fix: Records tab has its own server-side fetch + pagination state
  const [recordsTickets, setRecordsTickets] = useState<Ticket[]>([])
  const [isRecordsLoading, setIsRecordsLoading] = useState(false)
  const [recordsPage, setRecordsPage] = useState(1)
  const [recordsTotalPages, setRecordsTotalPages] = useState(1)
  const [recordsTotalCount, setRecordsTotalCount] = useState(0)
  const [recordsHasNext, setRecordsHasNext] = useState(false)
  const [recordsHasPrevious, setRecordsHasPrevious] = useState(false)
  
  const { user } = useAuthStore()

  // The report covers every ticket the CURRENT FILTERS select, across all pages — the component
  // used to receive `tickets`, which is one page of 20.
  const reportData = useReportData<Ticket>('/api/tickets', () => toReportParams({
    search: searchTerm,
    status: statusFilter,
    priority: priorityFilter,
    department: (user && user.accessLevel !== 'super_admin' && !showOpenTickets)
      ? user.department
      : departmentFilter,
    reportType: reportTypeFilter,
    durationType: durationTypeFilter,
    startDate: startDateFilter,
    endDate: endDateFilter,
    isOpenTicket: showOpenTickets || undefined,
    sortBy: 'loggedDateTime',
    sortOrder: 'desc',
  }), 'tickets')

  // Fetch departments for the dropdown
  const { data: departmentsData, isLoading: departmentsLoading, error: departmentsError } = useDepartments()
  const departments = departmentsData?.data?.departments || []

  // Fetch activities-tab tickets (server-side)
  const fetchTickets = useCallback(async (page: number = 1) => {
    setIsLoading(true)
    try {
      const filters: TicketFilters = {
        search: searchTerm || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        priority: priorityFilter !== 'all' ? priorityFilter : undefined,
        department: departmentFilter !== 'all' ? departmentFilter : undefined,
        reportType: reportTypeFilter !== 'all' ? reportTypeFilter : undefined,
        durationType: durationTypeFilter !== 'all' ? (durationTypeFilter as 'planned' | 'unplanned') : undefined,
        startDate: startDateFilter || undefined,
        endDate: endDateFilter || undefined,
        isOpenTicket: showOpenTickets || undefined,
        sortBy: 'loggedDateTime',
        sortOrder: 'desc',
        page,
        limit: 20,
      }

      if (user && user.accessLevel !== 'super_admin' && !showOpenTickets) {
        filters.department = user.department
      }

      const result = await ticketsApi.getTickets(filters)

      if (result.success && result.data) {
        const data = result.data as any
        setTickets(data.tickets || [])
        setFilteredTickets(data.tickets || [])
        const pagination = data.pagination
        if (pagination) {
          setCurrentPage(pagination.currentPage)
          setTotalPages(pagination.totalPages)
          setTotalCount(pagination.totalCount)
          setHasNext(pagination.hasNext)
          setHasPrevious(pagination.hasPrevious)
        }
      } else {
        toast.error('Failed to fetch tickets')
      }
    } catch (error) {
      console.error('Error fetching tickets:', error)
      toast.error('Error fetching tickets')
    } finally {
      setIsLoading(false)
    }
  }, [searchTerm, statusFilter, priorityFilter, departmentFilter, reportTypeFilter, durationTypeFilter, startDateFilter, endDateFilter, showOpenTickets, user])

  // Issue 11 Fix: Server-side fetch for Records tab (completed + verified)
  const fetchRecordsTickets = useCallback(async (page: number = 1) => {
    setIsRecordsLoading(true)
    try {
      const filters: TicketFilters = {
        status: 'completed',
        department: (user && user.accessLevel !== 'super_admin') ? user.department : undefined,
        sortBy: 'loggedDateTime',
        sortOrder: 'desc',
        page,
        limit: 20,
      }

      const result = await ticketsApi.getTickets(filters)
      if (result.success && result.data) {
        const data = result.data as any
        setRecordsTickets(data.tickets || [])
        const pagination = data.pagination
        if (pagination) {
          setRecordsPage(pagination.currentPage)
          setRecordsTotalPages(pagination.totalPages)
          setRecordsTotalCount(pagination.totalCount)
          setRecordsHasNext(pagination.hasNext)
          setRecordsHasPrevious(pagination.hasPrevious)
        }
      } else {
        toast.error('Failed to fetch records')
      }
    } catch (error) {
      console.error('Error fetching records:', error)
      toast.error('Error fetching records')
    } finally {
      setIsRecordsLoading(false)
    }
  }, [user])

  // Primary filter/page change triggers a server fetch
  useEffect(() => {
    fetchTickets(1)
    setCurrentPage(1)
  }, [statusFilter, priorityFilter, departmentFilter, reportTypeFilter, durationTypeFilter, startDateFilter, endDateFilter, showOpenTickets, user])

  useEffect(() => {
    fetchTickets(currentPage)
  }, [currentPage])

  // Issue 12 Fix: Debounced server-side search trigger
  useEffect(() => {
    const timer = setTimeout(() => {
      setCurrentPage(1)
      fetchTickets(1)
    }, 400)
    return () => clearTimeout(timer)
  }, [searchTerm])

  // Auto-select department for non-super_admin users
  useEffect(() => {
    if (user && user.accessLevel !== 'super_admin' && user.department && departmentFilter === 'all') {
      setDepartmentFilter(user.department)
    }
  }, [user])

  // Records tab: fetch whenever tab switches to 'records' or page changes
  useEffect(() => {
    if (activeTab === 'records') {
      fetchRecordsTickets(recordsPage)
    }
  }, [activeTab, recordsPage])







  // Check if department filter should be disabled
  const isDepartmentFilterDisabled = () => {
    return user?.accessLevel !== 'super_admin'
  }

  // Pagination handlers
  const handlePageChange = (page: number) => {
    setCurrentPage(page)
  }

  const handlePreviousPage = () => {
    if (hasPrevious) {
      setCurrentPage(prev => prev - 1)
    }
  }

  const handleNextPage = () => {
    if (hasNext) {
      setCurrentPage(prev => prev + 1)
    }
  }



  // Issue 13 Fix: All navigation uses Next.js router.push instead of window.location.href
  const handleViewTicket = (ticket: Ticket) => {
    router.push(`/tickets/${ticket.id}`)
  }

  const handleEditTicket = (ticket: Ticket) => {
    router.push(`/tickets/${ticket.id}?edit=true`)
  }

  const handleGenerateReport = (ticket: Ticket) => {
    generateIndividualTicketReport({ ticket });
  }

  const handleStartTicket = (ticket: Ticket) => {
    router.push(`/tickets/${ticket.id}?start=true`)
  }

  const handleDeleteTicket = async (ticket: Ticket) => {
    const ok = await confirm({
      title: 'Delete Ticket',
      description: `Are you sure you want to delete ticket ${ticket.ticketId}? This action cannot be undone.`,
    })
    if (!ok) {
      return
    }
    try {
      const result = await ticketsApi.deleteTicket(ticket.id)
      if (result.success) {
        toast.success(`Ticket ${ticket.ticketId} deleted successfully`)
        setTickets(prev => prev.filter(t => t.id !== ticket.id))
        setFilteredTickets(prev => prev.filter(t => t.id !== ticket.id))
      } else {
        toast.error(result.message || result.error || 'Failed to delete ticket')
      }
    } catch (error) {
      console.error('Error deleting ticket:', error)
      toast.error('Error deleting ticket')
    }
  }

  // A `handleUpdateStatus` used to sit here, passed to nothing. The status change is raised from the
  // work dialog on the ticket detail page, which calls `ticketsApi.updateTicketStatus` directly;
  // keeping a second copy here left three status paths in the module and no way to tell which was
  // live. Approving a parked change is `handleApproveStatus` below.

  // Check if user can approve status changes
  const canApproveStatus = user?.accessLevel === 'super_admin' || 
                          user?.role === 'manager' || 
                          user?.accessLevel === 'department_admin'

  // Check if user can modify tickets
  const canModifyTickets = user?.accessLevel === 'super_admin' || 
                          user?.accessLevel === 'department_admin' || 
                          user?.role === 'manager'

  // Check if user can verify tickets
  const canVerifyTickets = user?.accessLevel === 'super_admin' || 
                          user?.accessLevel === 'department_admin'

  // Handle ticket verification
  const handleVerifyTicket = (ticket: Ticket) => {
    setTicketToVerify(ticket)
    setAdminNotes('')
    setVerifyDialogOpen(true)
  }

  // Issue 14 Fix: Uses ticketsApi — no inline fetch
  const handleVerifyConfirm = async () => {
    if (!ticketToVerify) return false
    try {
      const result = await ticketsApi.verifyTicket(ticketToVerify.id, adminNotes.trim() || undefined)
      if (result.success) {
        toast.success('Ticket verified successfully')
        const updatedTicket = result.data as Ticket
        setTickets(prev => prev.map(t => t.id === ticketToVerify.id ? updatedTicket : t))
        setFilteredTickets(prev => prev.map(t => t.id === ticketToVerify.id ? updatedTicket : t))
        // Also refresh records tab if it's open
        if (activeTab === 'records') fetchRecordsTickets(recordsPage)
        setVerifyDialogOpen(false)
        setTicketToVerify(null)
        setAdminNotes('')
        return true
      } else {
        toast.error((result as any).message || 'Failed to verify ticket')
        return false
      }
    } catch (error) {
      console.error('Error verifying ticket:', error)
      toast.error('Error verifying ticket')
      return false
    }
  }

  // Issue 14 Fix: Uses ticketsApi — no inline fetch
  const handleApproveStatus = async (ticketId: string, action: 'approve' | 'reject') => {
    try {
      const result = await ticketsApi.approveStatus(ticketId, action,
        action === 'approve' ? 'Status change approved' : 'Status change rejected'
      )
      if (result.success) {
        toast.success((result as any).message || 'Done')
        const updated = result.data as Ticket
        setTickets(prev => prev.map(t => t.id === ticketId ? { ...t, ...updated } as Ticket : t))
        setFilteredTickets(prev => prev.map(t => t.id === ticketId ? { ...t, ...updated } as Ticket : t))
      } else {
        toast.error((result as any).message || 'Failed to process approval')
      }
    } catch (error) {
      console.error('Error processing approval:', error)
      toast.error('Error processing approval')
    }
  }

  return (
    <PageLayout>
      <PageHeader>
            <div className="flex flex-wrap gap-2 justify-between mt-4 items-center">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Tickets</h1>
              <p className="text-muted-foreground mt-1">Manage support tickets and service requests</p>
            </div>
            <div className="flex gap-2">
              <Button 
                variant="outline"
                disabled={reportData.isLoading}
                onClick={async () => {
                  // Open only on success. A failed fetch used to open an EMPTY report with no
                  // explanation, which reads as "no tickets match" rather than "the fetch failed".
                  const rows = await reportData.load()
                  if (!rows) {
                    toast.error('Could not load the report data. Please try again.')
                    return
                  }
                  setIsOverallReportOpen(true)
                }}
                className="flex items-center gap-2"
              >
                <BarChart3 className="h-4 w-4" />
                Generate Report
              </Button>
              <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="mr-2 h-4 w-4" />
                    Create Ticket
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
                  {/* The form supplies only a DialogFooter, so without this the dialog had no
                      accessible name and Radix logged a DialogTitle warning on every open. The form
                      already shows its own visible heading, so this one is for screen readers. */}
                  <DialogHeader className="sr-only">
                    <DialogTitle>Create Ticket</DialogTitle>
                  </DialogHeader>
                  <TicketCreationForm
                    onSuccess={() => {
                      setIsDialogOpen(false)
                      fetchTickets() // Refresh the tickets list
                    }}
                    onCancel={() => setIsDialogOpen(false)}
                  />
                </DialogContent>
              </Dialog>
            </div>
          </div>
      </PageHeader>

      <PageContent>
        {/* Filters — shared FilterBar so the layout matches /employees */}
        <FilterBar
          className="mb-4"
          search={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search tickets..."
          activeCount={[
            searchTerm !== "",
            statusFilter !== "all",
            priorityFilter !== "all",
            departmentFilter !== "all",
            reportTypeFilter !== "all",
            durationTypeFilter !== "all",
            !!startDateFilter,
            !!endDateFilter,
            showOpenTickets,
          ].filter(Boolean).length}
          onClear={() => {
            setSearchTerm("")
            setStatusFilter("all")
            setPriorityFilter("all")
            if (!isDepartmentFilterDisabled()) setDepartmentFilter("all")
            setReportTypeFilter("all")
            setDurationTypeFilter("all")
            setStartDateFilter("")
            setEndDateFilter("")
            setShowOpenTickets(false)
          }}
          columns="md:grid-cols-2 lg:grid-cols-3"
        >
          <div className="space-y-2">
            <Label className="text-sm font-medium">Status</Label>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger><SelectValue placeholder="All statuses" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="in-progress">In Progress</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-medium">Priority</Label>
            <Select value={priorityFilter} onValueChange={setPriorityFilter}>
              <SelectTrigger><SelectValue placeholder="All priorities" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Priorities</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="low">Low</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-medium">Department</Label>
            <Select
              value={departmentFilter}
              onValueChange={setDepartmentFilter}
              disabled={departmentsLoading || isDepartmentFilterDisabled()}
            >
              <SelectTrigger>
                <SelectValue placeholder={
                  departmentsLoading ? "Loading..." :
                  isDepartmentFilterDisabled() ? user?.department || "Your Department" :
                  "All departments"
                } />
              </SelectTrigger>
              <SelectContent>
                {user?.accessLevel === 'super_admin' && (
                  <SelectItem value="all">All Departments</SelectItem>
                )}
                {departmentsLoading ? (
                  <SelectItem value="loading" disabled>Loading departments...</SelectItem>
                ) : departmentsError ? (
                  <SelectItem value="error" disabled>Error loading departments</SelectItem>
                ) : departments.length === 0 ? (
                  <SelectItem value="none" disabled>No departments found</SelectItem>
                ) : (
                  departments.map((dept) => (
                    <SelectItem key={dept.id} value={dept.name}>{dept.name}</SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-medium">Report Type</Label>
            <Select value={reportTypeFilter} onValueChange={setReportTypeFilter}>
              <SelectTrigger><SelectValue placeholder="All types" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="service">Service</SelectItem>
                <SelectItem value="maintenance">Maintenance</SelectItem>
                <SelectItem value="incident">Incident</SelectItem>
                <SelectItem value="breakdown">Breakdown</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-medium">Work Type</Label>
            <Select value={durationTypeFilter} onValueChange={setDurationTypeFilter}>
              <SelectTrigger><SelectValue placeholder="All work types" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Work Types</SelectItem>
                <SelectItem value="planned">Planned</SelectItem>
                <SelectItem value="unplanned">Unplanned</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Native date inputs — the range is two bounds, not a calendar widget, and the API
              already accepts them. No picker dependency for what the platform does. */}
          <div className="space-y-2">
            <Label htmlFor="ticket-from" className="text-sm font-medium">Logged From</Label>
            <Input
              id="ticket-from"
              type="date"
              value={startDateFilter}
              max={endDateFilter || undefined}
              onChange={(e) => setStartDateFilter(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="ticket-to" className="text-sm font-medium">Logged To</Label>
            <Input
              id="ticket-to"
              type="date"
              value={endDateFilter}
              min={startDateFilter || undefined}
              onChange={(e) => setEndDateFilter(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-medium">View</Label>
            <Select value={showOpenTickets ? "open" : "all"} onValueChange={(value) => setShowOpenTickets(value === "open")}>
              <SelectTrigger><SelectValue placeholder="All tickets" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">My Department</SelectItem>
                <SelectItem value="open">Open Tickets Only</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </FilterBar>

        {/* Tickets Tabs */}
        <Card className="glass-card"
        >
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-lg">
              <FileText className="h-4 w-4" />
              Tickets Management
            </CardTitle>
            <CardDescription className="text-sm">
              {showOpenTickets 
                ? 'Showing open tickets visible to all departments' 
                : user?.accessLevel === 'super_admin' 
                  ? 'Showing tickets from all departments' 
                  : `Showing tickets for ${user?.department || 'your department'}`
              }
              {totalCount > 0 && (
                <span className="block mt-1 text-xs text-muted-foreground">
                  Showing {((currentPage - 1) * 20) + 1}-{Math.min(currentPage * 20, totalCount)} of {totalCount} tickets
                </span>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <div className="px-6 border-b pb-2">
                <TabsList className="grid w-fit grid-cols-2">
                  <TabsTrigger value="activities" className="flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Activities ({filteredTickets.length})
                  </TabsTrigger>
                  <TabsTrigger value="records" className="flex items-center gap-2">
                    <Shield className="h-4 w-4" />
                    Records ({recordsTotalCount})
                  </TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="activities" className="mt-0">
                <div className="space-y-4">
                  {isLoading ? (
                    // Skeleton rows inside the table keep the header mounted, so the layout does not
                    // jump when the rows arrive (was a bare "Loading tickets..." text block).
                    <TicketListTable tickets={[]} isLoading currentUser={user} />
                  ) : filteredTickets.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8">
                      <FileText className="h-12 w-12 text-muted-foreground mb-4" />
                      <h3 className="text-lg font-semibold mb-2">No tickets found</h3>
                      <p className="text-muted-foreground mb-4">Try adjusting your filters or create a new ticket</p>
                      <Button onClick={() => setIsDialogOpen(true)}>
                        <Plus className="mr-2 h-4 w-4" />
                        Create First Ticket
                      </Button>
                    </div>
                  ) : (
                    <>
                      <TicketListTable
                        tickets={filteredTickets}
                        onView={handleViewTicket}
                        onEdit={handleEditTicket}
                        onDelete={handleDeleteTicket}
                        onStartTicket={handleStartTicket}
                        onGenerateReport={handleGenerateReport}
                        onVerify={handleVerifyTicket}
                        onApproveStatus={handleApproveStatus}
                        canModify={canModifyTickets}
                        canVerify={canVerifyTickets}
                        canApproveStatus={canApproveStatus}
                        currentUser={user}
                      />
                      
                      {/* Pagination for Activities */}
                      {totalPages > 1 && (
                        <div className="flex justify-center mt-6 px-6 pb-6">
                          <Pagination>
                            <PaginationContent>
                              <PaginationItem>
                                <PaginationPrevious 
                                  href="#"
                                  onClick={(e) => {
                                    e.preventDefault()
                                    handlePreviousPage()
                                  }}
                                  className={!hasPrevious ? "pointer-events-none opacity-50" : "cursor-pointer"}
                                />
                              </PaginationItem>
                              
                              {/* Page numbers */}
                              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                let pageNum
                                if (totalPages <= 5) {
                                  pageNum = i + 1
                                } else if (currentPage <= 3) {
                                  pageNum = i + 1
                                } else if (currentPage >= totalPages - 2) {
                                  pageNum = totalPages - 4 + i
                                } else {
                                  pageNum = currentPage - 2 + i
                                }
                                
                                return (
                                  <PaginationItem key={pageNum}>
                                    <PaginationLink
                                      href="#"
                                      onClick={(e) => {
                                        e.preventDefault()
                                        handlePageChange(pageNum)
                                      }}
                                      isActive={currentPage === pageNum}
                                      className="cursor-pointer"
                                    >
                                      {pageNum}
                                    </PaginationLink>
                                  </PaginationItem>
                                )
                              })}
                              
                              {totalPages > 5 && currentPage < totalPages - 2 && (
                                <PaginationItem>
                                  <PaginationEllipsis />
                                </PaginationItem>
                              )}
                              
                              <PaginationItem>
                                <PaginationNext 
                                  href="#"
                                  onClick={(e) => {
                                    e.preventDefault()
                                    handleNextPage()
                                  }}
                                  className={!hasNext ? "pointer-events-none opacity-50" : "cursor-pointer"}
                                />
                              </PaginationItem>
                            </PaginationContent>
                          </Pagination>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="records" className="mt-0">
                <div className="space-y-4">
                  {/* Issue 11 Fix: Records tab uses its own server-fetched data with own pagination */}
                  <TicketRecordsTable
                    records={recordsTickets}
                    isLoading={isRecordsLoading}
                    isAdmin={canVerifyTickets}
                    onVerify={async (ticketId: string, notes?: string) => {
                      const ticket = recordsTickets.find(t => t.id === ticketId)
                      if (ticket) {
                        setTicketToVerify(ticket)
                        setAdminNotes(notes || '')
                        return await handleVerifyConfirm()
                      }
                      return false
                    }}
                  />
                  
                  {/* Records-specific pagination */}
                  {recordsTotalPages > 1 && recordsTickets.length > 0 && (
                    <div className="flex justify-center mt-6 px-6 pb-6">
                      <Pagination>
                        <PaginationContent>
                          <PaginationItem>
                            <PaginationPrevious
                              href="#"
                              onClick={e => { e.preventDefault(); if (recordsHasPrevious) setRecordsPage(p => p - 1) }}
                              className={!recordsHasPrevious ? "pointer-events-none opacity-50" : "cursor-pointer"}
                            />
                          </PaginationItem>
                          {Array.from({ length: Math.min(5, recordsTotalPages) }, (_, i) => {
                            let p = i + 1
                            if (recordsTotalPages > 5) {
                              if (recordsPage <= 3) p = i + 1
                              else if (recordsPage >= recordsTotalPages - 2) p = recordsTotalPages - 4 + i
                              else p = recordsPage - 2 + i
                            }
                            return (
                              <PaginationItem key={p}>
                                <PaginationLink
                                  href="#"
                                  onClick={e => { e.preventDefault(); setRecordsPage(p) }}
                                  isActive={recordsPage === p}
                                  className="cursor-pointer"
                                >{p}</PaginationLink>
                              </PaginationItem>
                            )
                          })}
                          {recordsTotalPages > 5 && recordsPage < recordsTotalPages - 2 && (
                            <PaginationItem><PaginationEllipsis /></PaginationItem>
                          )}
                          <PaginationItem>
                            <PaginationNext
                              href="#"
                              onClick={e => { e.preventDefault(); if (recordsHasNext) setRecordsPage(p => p + 1) }}
                              className={!recordsHasNext ? "pointer-events-none opacity-50" : "cursor-pointer"}
                            />
                          </PaginationItem>
                        </PaginationContent>
                      </Pagination>
                    </div>
                  )}
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {/* Ticket Verification Dialog */}
        <Dialog open={verifyDialogOpen} onOpenChange={setVerifyDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Verify Ticket</DialogTitle>
              <DialogDescription>
                Review and verify the ticket completion
              </DialogDescription>
            </DialogHeader>
            
            {ticketToVerify && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <strong>Ticket ID:</strong> {ticketToVerify.ticketId}
                  </div>
                  <div>
                    <strong>Priority:</strong> {ticketToVerify.priority}
                  </div>
                  <div>
                    <strong>Department:</strong> {ticketToVerify.department}
                  </div>
                  <div>
                    <strong>Status:</strong> {ticketToVerify.status}
                  </div>
                  <div className="col-span-2">
                    <strong>Subject:</strong> {ticketToVerify.subject}
                  </div>
                  <div className="col-span-2">
                    <strong>Description:</strong> {ticketToVerify.description}
                  </div>
                  {ticketToVerify.solution && (
                    <div className="col-span-2">
                      <strong>Solution:</strong> {ticketToVerify.solution}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Admin Verification Notes</label>
                  <Textarea
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    placeholder="Add verification notes or feedback..."
                    rows={3}
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button 
                variant="outline" 
                onClick={() => setVerifyDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button 
                onClick={handleVerifyConfirm}
                className="bg-green-600 hover:bg-green-700"
              >
                <Shield className="mr-2 h-4 w-4" />
                Verify Ticket
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Overall Report */}
        <TicketsOverallReport
          tickets={reportData.rows}
          isOpen={isOverallReportOpen}
          onClose={() => setIsOverallReportOpen(false)}
        />
      </PageContent>
      {dialog}
    </PageLayout>
  )
} 