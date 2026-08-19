"use client"

import { useState, useEffect } from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { PageLayout, PageHeader, PageContent } from "@/components/page-layout"
import {
  ArrowLeft,
  Edit,
  Save,
  X,
  Clock,
  AlertCircle,
  CheckCircle,
  XCircle,
  User,
  Building,
  Calendar,
  Trash2,
  FileDown,
  Timer,
  Shield
} from "lucide-react"
import { toast } from "sonner"
import { ticketsApi } from "@/lib/tickets-api"
import { TicketReport } from "@/components/ticket-report"
import { TicketMaintenanceScheduleDialog } from "@/components/ticket/ticket-maintenance-schedule-dialog"
import { TicketBasicInfoCard } from "@/components/ticket/ticket-basic-info-card"
import { TicketAdditionalInfoCard } from "@/components/ticket/ticket-additional-info-card"
import { TicketMediaCards } from "@/components/ticket/ticket-media-cards"
import { TicketActivityLog } from "@/components/ticket/ticket-activity-log"
import { useAuthStore } from "@/stores/auth-store"
import { uploadToCloudinary } from "@/lib/cloudinary-config"
import { calculateTicketDuration } from "@/lib/ticket-time-utils"
import type { Ticket } from "@/types/ticket"
import { useConfirm } from "@/components/common/confirm-dialog"
import { formatDateTime as fmtDateTime } from "@/lib/date-utils"
import { getTicketStatusVariant } from "@/lib/constants/status-colors"

export default function TicketDetailPage() {
  const { confirm, dialog } = useConfirm()
  const params = useParams()
  const router = useRouter()
  const searchParams = useSearchParams()
  const ticketId = params.id as string
  const { user } = useAuthStore()

  // Check if edit mode is requested via query parameter
  const editMode = searchParams.get('edit') === 'true'
  // Check if start work mode is requested via query parameter
  const startMode = searchParams.get('start') === 'true'

  const handleImageClick = (imageUrl: string) => {
    window.open(imageUrl, '_blank');
  };

  const handleVideoClick = (videoUrl: string) => {
    window.open(videoUrl, '_blank');
  };

  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isEditing, setIsEditing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [newActivityRemark, setNewActivityRemark] = useState("")
  const [activeTab, setActiveTab] = useState("details")
  const [isAddingActivity, setIsAddingActivity] = useState(false)
  const [isReportDialogOpen, setIsReportDialogOpen] = useState(false)
  const [isMaintenanceScheduleDialogOpen, setIsMaintenanceScheduleDialogOpen] = useState(false)
  const [isDecidingStatus, setIsDecidingStatus] = useState(false)

  // Form state for editing
  const [formData, setFormData] = useState({
    subject: "",
    description: "",
    priority: "medium" as const,
    status: "open" as const,
    department: "",
    area: "",
    inCharge: "",
    equipmentId: "",
    solution: "",
    reportType: {
      service: false,
      maintenance: false,
      incident: false,
      breakdown: false,
    },
    isOpenTicket: false,
    assignedDepartments: [] as string[],
    assignedUsers: [] as string[],
    images: [] as string[], // Existing image URLs
    imageFiles: [] as File[], // New image files to upload
    videos: [] as string[], // Existing video URLs
    videoFiles: [] as File[], // New video files to upload
  })

  // Fetch ticket details
  const fetchTicket = async () => {
    setIsLoading(true)
    try {
      const response = await ticketsApi.getTicketById(ticketId)
      if (response.success && response.data) {
        const ticketData = response.data as Ticket
        setTicket(ticketData)
        setFormData({
          subject: ticketData.subject,
          description: ticketData.description,
          priority: ticketData.priority as typeof formData.priority,
          status: ticketData.status as typeof formData.status,
          department: ticketData.department,
          area: ticketData.area,
          inCharge: ticketData.inCharge,
          equipmentId: ticketData.equipmentId || "",
          solution: ticketData.solution || "",
          reportType: ticketData.reportType,
          isOpenTicket: ticketData.isOpenTicket,
          assignedDepartments: ticketData.assignedDepartments,
          assignedUsers: ticketData.assignedUsers,
          images: ticketData.images || [],
          imageFiles: [],
          videos: ticketData.videos || [],
          videoFiles: [],
        })
      } else {
        toast.error(response.message || "Failed to fetch ticket")
        router.push("/tickets")
      }
    } catch (error) {
      console.error("Error fetching ticket:", error)
      toast.error("Error fetching ticket")
      router.push("/tickets")
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (ticketId) {
      fetchTicket()
    }
  }, [ticketId])

  // Set edit mode if requested via query parameter
  useEffect(() => {
    if (editMode && ticket && ticket.status !== 'verified' && ticket.status !== 'cancelled') {
      setIsEditing(true)
    }
  }, [editMode, ticket])

  // Auto-open start ticket dialog if requested via query parameter
  useEffect(() => {
    if (startMode && ticket && !isMaintenanceScheduleDialogOpen && ticket.status !== 'verified' && ticket.status !== 'cancelled') {
      setIsMaintenanceScheduleDialogOpen(true)
      // Remove the start parameter from URL
      const newUrl = new URL(window.location.href)
      newUrl.searchParams.delete('start')
      window.history.replaceState({}, '', newUrl.toString())
    }
  }, [startMode, ticket, isMaintenanceScheduleDialogOpen])

  // Handle form changes
  const handleFormChange = (field: string, value: any) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }))
  }

  // Handle report type changes
  const handleReportTypeChange = (type: keyof typeof formData.reportType, checked: boolean) => {
    setFormData(prev => ({
      ...prev,
      reportType: {
        ...prev.reportType,
        [type]: checked
      }
    }))
  }

  // Handle image changes
  const handleImagesChange = (newImages: string[]) => {
    setFormData(prev => ({
      ...prev,
      images: newImages
    }))
  }

  const handleImageFilesChange = (newFiles: File[]) => {
    setFormData(prev => ({
      ...prev,
      imageFiles: newFiles
    }))
  }

  // Handle video changes
  const handleVideosChange = (newVideos: string[]) => {
    setFormData(prev => ({
      ...prev,
      videos: newVideos
    }))
  }

  const handleVideoFilesChange = (newFiles: File[]) => {
    setFormData(prev => ({
      ...prev,
      videoFiles: newFiles
    }))
  }

  // Save ticket changes
  const handleSave = async () => {
    setIsSaving(true)
    try {
      // Upload new images to Cloudinary if any
      let uploadedImageUrls: string[] = [];
      
      if (formData.imageFiles && formData.imageFiles.length > 0) {
        toast.info('Uploading images...');
        
        for (const imageFile of formData.imageFiles) {
          try {
            const imageUrl = await uploadToCloudinary(imageFile, 'tickets/images');
            uploadedImageUrls.push(imageUrl);
            console.log('🖼️ Ticket image uploaded:', imageUrl);
          } catch (error) {
            console.error('🖼️ Image upload failed:', error);
            toast.error(`Failed to upload image: ${imageFile.name}`);
          }
        }
      }

      // Upload new videos to Cloudinary if any
      let uploadedVideoUrls: string[] = [];
      
      if (formData.videoFiles && formData.videoFiles.length > 0) {
        toast.info('Uploading videos...');
        
        for (const videoFile of formData.videoFiles) {
          try {
            const videoUrl = await uploadToCloudinary(videoFile, 'tickets/videos');
            uploadedVideoUrls.push(videoUrl);
            console.log('🎥 Ticket video uploaded:', videoUrl);
          } catch (error) {
            console.error('🎥 Video upload failed:', error);
            toast.error(`Failed to upload video: ${videoFile.name}`);
          }
        }
      }

      // Combine existing media with newly uploaded media
      const finalImages = [...formData.images, ...uploadedImageUrls];
      const finalVideos = [...formData.videos, ...uploadedVideoUrls];

      // Create update data with images and videos
      const updateData = {
        ...formData,
        images: finalImages,
        videos: finalVideos,
        // Remove file arrays as they shouldn't be sent to backend
        imageFiles: undefined,
        videoFiles: undefined
      };

      const response = await ticketsApi.updateTicket(ticketId, updateData)
      if (response.success) {
        toast.success("Ticket updated successfully")
        setIsEditing(false)
        // Clear media files since they've been uploaded
        setFormData(prev => ({
          ...prev,
          imageFiles: [],
          videoFiles: []
        }))
        await fetchTicket() // Refresh ticket data
      } else {
        toast.error(response.message || "Failed to update ticket")
      }
    } catch (error) {
      console.error("Error updating ticket:", error)
      toast.error("Error updating ticket")
    } finally {
      setIsSaving(false)
    }
  }

  // Add activity log entry
  const handleAddActivity = async () => {
    if (!newActivityRemark.trim()) {
      toast.error("Please enter a remark")
      return
    }

    setIsAddingActivity(true)
    try {
      const response = await ticketsApi.addActivityLog(ticketId, newActivityRemark.trim())
      if (response.success) {
        toast.success("Activity log added")
        setNewActivityRemark("")
        fetchTicket() // Refresh ticket data
      } else {
        toast.error(response.message || "Failed to add activity log")
      }
    } catch (error) {
      console.error("Error adding activity log:", error)
      toast.error("Error adding activity log")
    } finally {
      setIsAddingActivity(false)
    }
  }

  // Handle maintenance schedule creation
  const handleMaintenanceSchedule = async (
    ticketId: string,
    maintenanceData: {
      startTime: string;
      endTime: string;
      durationType: 'planned' | 'unplanned';
      remarks: string;
      status: string;
      solution?: string;
    }
  ): Promise<boolean> => {
    try {
      // Ensure we have ticket data
      if (!ticket) {
        toast.error("Ticket data not available");
        return false;
      }

      // Calculate duration if both times are provided
      const duration = maintenanceData.endTime
        ? calculateTicketDuration(maintenanceData.startTime, maintenanceData.endTime)
        : null;

      // The work details and the STATUS are saved by two different calls on purpose.
      //
      // Everything here used to go through `updateTicket` (PUT), which writes `status` directly. That
      // silently bypassed the two-tier approval flow: a technician marking work "completed" applied
      // it immediately, and `/status` — the route that parks a non-admin's change as pending for an
      // admin to approve — was never called by any screen. Sending the status through `/status` for
      // every role keeps one code path and lets the server decide whether it applies or parks.
      const { status: requestedStatus, ...workDetails } = maintenanceData;

      const response = await ticketsApi.updateTicket(ticketId, {
        // Include existing ticket data to satisfy API requirements
        subject: ticket?.subject,
        description: ticket?.description,
        priority: ticket?.priority,
        department: ticket?.department,
        area: ticket?.area,
        inCharge: ticket?.inCharge,
        equipmentId: ticket?.equipmentId,
        reportType: ticket?.reportType,
        isOpenTicket: ticket?.isOpenTicket,
        assignedDepartments: ticket?.assignedDepartments,
        assignedUsers: ticket?.assignedUsers,
        // Add the new maintenance data (status is sent separately, see above)
        ...workDetails,
        ...(duration !== null && { duration }),
        // Add activity log entry for work scheduling
        activityLogEntry: {
          action: 'Work Started',
          remarks: `Work started - ${maintenanceData.remarks}`,
          duration: duration || undefined,
        }
      } as any);

      if (!response.success) {
        toast.error(response.message || response.error || "Failed to start work");
        return false;
      }

      if (requestedStatus && requestedStatus !== ticket.status) {
        const statusResponse = await ticketsApi.updateTicketStatus(
          ticketId,
          requestedStatus,
          maintenanceData.remarks
        );

        if (!statusResponse.success) {
          // The work details did save, so say so rather than implying nothing happened.
          toast.error(
            (statusResponse as any).message ||
              "Work details saved, but the status change was not accepted"
          );
          await fetchTicket();
          return false;
        }

        // A non-admin's change is parked for approval; tell them that instead of "completed".
        if ((statusResponse.data as any)?.statusApproval?.pending) {
          toast.success("Work saved. Status change sent to an administrator for approval.");
          await fetchTicket();
          return true;
        }
      }

      toast.success("Work started successfully");
      await fetchTicket(); // Refresh ticket data
      return true;
    } catch (error) {
      console.error("Error starting work:", error);
      toast.error("Error starting work");
      return false;
    }
  }

  // Scope on accessLevel, never `role` — login maps BOTH super_admin and department_admin to the
  // JWT claim `role: 'admin'`, so a role check would leave every department admin unscoped.
  const pendingApproval = (ticket as any)?.statusApproval?.pending
    ? (ticket as any).statusApproval
    : null
  const canApproveStatus =
    user?.accessLevel === 'super_admin' ||
    (user?.accessLevel === 'department_admin' && ticket?.department === user?.department)

  const handleDecideStatus = async (action: 'approve' | 'reject') => {
    setIsDecidingStatus(true)
    try {
      const response = await ticketsApi.approveStatus(
        ticketId,
        action,
        action === 'approve' ? 'Status change approved' : 'Status change rejected'
      )

      if (response.success) {
        toast.success((response as any).message || `Status change ${action}d`)
        await fetchTicket()
      } else {
        toast.error((response as any).message || `Failed to ${action} the status change`)
      }
    } catch (error) {
      console.error(`Error processing ${action}:`, error)
      toast.error(`Error processing ${action}`)
    } finally {
      setIsDecidingStatus(false)
    }
  }

  // Delete ticket
  const handleDelete = async () => {
    const ok = await confirm({
      title: 'Delete Ticket',
      description: 'Are you sure you want to delete this ticket? This action cannot be undone.',
    })
    if (!ok) {
      return
    }

    try {
      const response = await ticketsApi.deleteTicket(ticketId)
      if (response.success) {
        toast.success("Ticket deleted successfully")
        router.push("/tickets")
      } else {
        toast.error(response.message || "Failed to delete ticket")
      }
    } catch (error) {
      console.error("Error deleting ticket:", error)
      toast.error("Error deleting ticket")
    }
  }

  // Get status icon and color
  // Shared map — the detail badge must match the list badge for the same ticket. `verified` was
  // missing from this switch entirely and fell through to the grey default.
  const DETAIL_STATUS_ICONS: Record<string, React.ReactNode> = {
    'open': <AlertCircle className="h-4 w-4" />,
    'in-progress': <Clock className="h-4 w-4" />,
    'pending': <Clock className="h-4 w-4" />,
    'completed': <CheckCircle className="h-4 w-4" />,
    'verified': <Shield className="h-4 w-4" />,
    'cancelled': <XCircle className="h-4 w-4" />,
  }

  const getStatusInfo = (status: string) => {
    const normalized = status.toLowerCase()
    return {
      icon: DETAIL_STATUS_ICONS[normalized] ?? <AlertCircle className="h-4 w-4" />,
      color: getTicketStatusVariant(normalized),
    }
  }

  // Format date (renders date + time; canonical MMM dd, yyyy HH:mm)
  const formatDate = (dateString: string) => fmtDateTime(dateString)

  // Format status for display
  const formatStatus = (status: string) => {
    switch (status.toLowerCase()) {
      case 'open': return 'Open'
      case 'in-progress': return 'In Progress'
      case 'pending': return 'Pending'
      case 'completed': return 'Completed'
      case 'verified': return 'Verified'
      case 'cancelled': return 'Cancelled'
      default: return status
    }
  }

  // Format priority for display
  const formatPriority = (priority: string) => {
    return priority.charAt(0).toUpperCase() + priority.slice(1)
  }

  // Check if user can delete tickets
  const canDeleteTicket = () => {
    if (!user || !ticket) return false
    
    // Super admin can delete ANY ticket at ANY state
    if (user.accessLevel === 'super_admin') return true
    
    // Verified tickets cannot be deleted by anyone else
    if (ticket.status === 'verified') return false
    
    // Completed tickets can only be deleted by department_admin
    if (ticket.status === 'completed') {
      if (user.accessLevel === 'department_admin' && ticket.department === user.department) return true
      return false
    }
    
    // Department head can delete tickets from their department
    if (user.accessLevel === 'department_admin' || user.role === 'manager') {
      return ticket.department === user.department
    }
    
    return false
  }

  // Check if user can edit tickets
  const canEditTicket = () => {
    if (!user || !ticket) return false
    
    // Verified or cancelled tickets cannot be edited
    if (ticket.status === 'verified' || ticket.status === 'cancelled') return false
    
    // Completed tickets can only be edited by super_admin or department_admin
    if (ticket.status === 'completed') {
      if (user.accessLevel === 'super_admin') return true
      if (user.accessLevel === 'department_admin' && ticket.department === user.department) return true
      return false
    }
    
    // Admins may edit within their scope.
    if (user.accessLevel === 'super_admin') return true
    if (user.accessLevel === 'department_admin' && ticket.department === user.department) return true

    // A normal user may edit only what they raised or were assigned. This used to `return true` for
    // every non-completed ticket — the comment here openly said it was left permissive — so any
    // technician could open a colleague's ticket by URL and overwrite it. The server now refuses
    // that (app/api/tickets/[id]/route.ts), and this stops offering an action that would 403.
    const isOwnWork =
      (ticket.createdBy && String(ticket.createdBy) === String(user.id)) ||
      (ticket.loggedBy && ticket.loggedBy === user.name) ||
      (ticket.assignedUsers && ticket.assignedUsers.includes(user.name))

    return Boolean(isOwnWork)
  }

  // Check if user can start a ticket
  const canStartTicket = () => {
    if (!user || !ticket) return false
    // Cannot start a completed, verified, or cancelled ticket
    if (ticket.status === 'completed' || ticket.status === 'verified' || ticket.status === 'cancelled') return false
    return true
  }

  if (isLoading) {
    return (
      <PageLayout>
        <PageContent>
          <div className="flex items-center justify-center py-8">
            <div className="text-muted-foreground">Loading ticket...</div>
          </div>
        </PageContent>
      </PageLayout>
    )
  }

  if (!ticket) {
    return (
      <PageLayout>
        <PageContent>
          <div className="flex items-center justify-center py-8">
            <div className="text-muted-foreground">Ticket not found</div>
          </div>
        </PageContent>
      </PageLayout>
    )
  }

  const statusInfo = getStatusInfo(ticket.status)

  return (
    <PageLayout>
      <PageHeader>
        <div className="flex flex-col space-y-4">
          {/* Back Navigation */}
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push("/tickets")}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Tickets
            </Button>
          </div>

          {/* Main Header */}
          <div className="flex flex-col lg:flex-row lg:justify-between lg:items-start gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <h1 className="text-3xl font-bold tracking-tight text-foreground">
                  {ticket.ticketId}
                </h1>
                <Badge variant={statusInfo.color as any} className="flex items-center gap-1">
                  {statusInfo.icon}
                  {formatStatus(ticket.status)}
                </Badge>
              </div>
              <h2 className="text-xl font-semibold text-foreground whitespace-pre-wrap break-all">{ticket.subject}</h2>
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <div className="flex items-center gap-1">
                  <Building className="h-4 w-4" />
                  {ticket.department}
                </div>
                <div className="flex items-center gap-1">
                  <User className="h-4 w-4" />
                  {ticket.loggedBy}
                </div>
                <div className="flex items-center gap-1">
                  <Calendar className="h-4 w-4" />
                  {formatDate(ticket.loggedDateTime)}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-2">
              {!isEditing && canEditTicket() ? (
                <Button onClick={() => setIsEditing(true)} className="flex items-center gap-2">
                  <Edit className="h-4 w-4" />
                  Edit Ticket
                </Button>
              ) : isEditing && canEditTicket() ? (
                <>
                  <Button onClick={handleSave} disabled={isSaving} className="flex items-center gap-2">
                    <Save className="h-4 w-4" />
                    {isSaving ? "Saving..." : "Save Changes"}
                  </Button>
                  <Button variant="outline" onClick={() => setIsEditing(false)} className="flex items-center gap-2">
                    <X className="h-4 w-4" />
                    Cancel
                  </Button>
                </>
              ) : null}

              {!isEditing && canStartTicket() && (
                <Button 
                  onClick={() => setIsMaintenanceScheduleDialogOpen(true)}
                  className="flex items-center gap-2"
                >
                  <Timer className="h-4 w-4" />
                  Start Ticket
                </Button>
              )}

              <Button variant="outline" onClick={() => setIsReportDialogOpen(true)} className="flex items-center gap-2">
                <FileDown className="h-4 w-4" />
                Generate Report
              </Button>
              {canDeleteTicket() && (
                <Button variant="destructive" onClick={handleDelete} className="flex items-center gap-2">
                  <Trash2 className="h-4 w-4" />
                  Delete
                </Button>
              )}
            </div>
          </div>
        </div>
      </PageHeader>

      <PageContent>
        {/* A status change requested by a technician parks here as pending. Before this banner the
            detail page did not mention `statusApproval` at all, so the request was invisible to the
            only people who could act on it. */}
        {pendingApproval && (
          <div className="mb-4 rounded-lg border border-l-2 border-l-primary bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-medium text-foreground">
                  Status change awaiting approval
                </p>
                <p className="text-sm text-muted-foreground">
                  {pendingApproval.requestedBy || "A team member"} requested this ticket be marked{" "}
                  <span className="font-medium text-foreground">
                    {formatStatus(pendingApproval.requestedStatus)}
                  </span>
                  .
                </p>
              </div>

              {canApproveStatus && (
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    disabled={isDecidingStatus}
                    onClick={() => handleDecideStatus("approve")}
                  >
                    {isDecidingStatus ? "Working…" : "Approve"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isDecidingStatus}
                    onClick={() => handleDecideStatus("reject")}
                  >
                    Reject
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* CONTROLLED, not `defaultValue`. Adding a comment calls `fetchTicket()`, which sets
            `isLoading` — and the early `if (isLoading) return …` branch above unmounts this whole
            tree. On remount an uncontrolled Tabs resets to its default, so the user was thrown back
            to Details and never saw the comment they had just written land. Holding the value in
            state keeps the tab across the remount. */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList>
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="activity">Activity Log</TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Basic Information */}
              <TicketBasicInfoCard
                isEditing={isEditing}
                formData={formData}
                handleFormChange={handleFormChange}
                ticket={ticket}
                statusInfo={statusInfo}
                formatStatus={formatStatus}
                formatPriority={formatPriority}
              />

              {/* Additional Information */}
              <TicketAdditionalInfoCard
                isEditing={isEditing}
                formData={formData}
                ticket={ticket}
                handleFormChange={handleFormChange}
                handleReportTypeChange={handleReportTypeChange}
                handleImagesChange={handleImagesChange}
                handleImageFilesChange={handleImageFilesChange}
                handleVideosChange={handleVideosChange}
                handleVideoFilesChange={handleVideoFilesChange}
                formatDate={formatDate}
              />
            </div>

            {/* Ticket Images + Videos */}
            <TicketMediaCards
              ticket={ticket}
              isEditing={isEditing}
              handleImageClick={handleImageClick}
              handleVideoClick={handleVideoClick}
            />

          </TabsContent>

          <TabsContent value="activity" className="space-y-6">
            <TicketActivityLog
              ticket={ticket}
              newActivityRemark={newActivityRemark}
              setNewActivityRemark={setNewActivityRemark}
              handleAddActivity={handleAddActivity}
              isAddingActivity={isAddingActivity}
              formatDate={formatDate}
            />
          </TabsContent>
        </Tabs>

        {/* Ticket Report Dialog */}
        {ticket && (
          <TicketReport
            ticket={ticket}
            isOpen={isReportDialogOpen}
            onClose={() => setIsReportDialogOpen(false)}
          />
        )}

        {/* Ticket Maintenance Schedule Dialog */}
        {ticket && (
          <TicketMaintenanceScheduleDialog
            ticket={ticket}
            isOpen={isMaintenanceScheduleDialogOpen}
            onOpenChange={setIsMaintenanceScheduleDialogOpen}
            onMaintenanceSchedule={handleMaintenanceSchedule}
            userInfo={user}
          />
        )}
      </PageContent>
      {dialog}
    </PageLayout>
  )
} 