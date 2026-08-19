"use client"

import dynamic from 'next/dynamic'
import { useState } from "react"
import { formatDate as fmtDate } from "@/lib/date-utils"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { MoreHorizontal, CheckCircle, XCircle, Clock, User, Calendar, Eye, Shield, MessageSquare, Trash2 } from "lucide-react"
import { LoadingSpinner } from "@/components/loading-spinner"
import { useMaintenanceStore } from "@/stores/maintenance-store"
import { useVerifyRecord, useInvalidateMaintenance } from "@/hooks/use-maintenance"
// Lazy: opened on user action, so it must not sit in this route's first-load bundle.
const MaintenanceRecordDetail = dynamic(() => import("./maintenance-record-detail").then(m => m.MaintenanceRecordDetail), { ssr: false })
import { useAuthStore } from "@/stores/auth-store"
import { formatDuration } from "@/lib/duration-utils"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { 
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import type { MaintenanceRecord, MaintenancePagination } from "@/types/maintenance"
import { apiClient, ApiError } from "@/lib/api"
import { toast } from "sonner"

interface MaintenanceRecordTableProps {
  records: MaintenanceRecord[]
  isLoading: boolean
  isAdmin: boolean
  pagination?: MaintenancePagination
  onPageChange?: (page: number) => void
}

export function MaintenanceRecordTable({ records, isLoading, isAdmin, pagination, onPageChange }: MaintenanceRecordTableProps) {
  const { mutate: verifyRecord } = useVerifyRecord()
  const invalidateMaintenance = useInvalidateMaintenance()
  const [verifyDialogOpen, setVerifyDialogOpen] = useState(false)
  const [detailDialogOpen, setDetailDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [selectedRecord, setSelectedRecord] = useState<MaintenanceRecord | null>(null)
  const [adminNotes, setAdminNotes] = useState("")
  const [isDeleting, setIsDeleting] = useState(false)
  
  const { user } = useAuthStore()
  
  // Check if user is super admin
  const isSuperAdmin = user?.accessLevel === 'super_admin'

  const handleVerifyClick = (record: MaintenanceRecord) => {
    setSelectedRecord(record)
    setAdminNotes("")
    setVerifyDialogOpen(true)
  }

  const handleDetailClick = (record: MaintenanceRecord) => {
    setSelectedRecord(record)
    setDetailDialogOpen(true)
  }

  const handleDeleteClick = (record: MaintenanceRecord) => {
    setSelectedRecord(record)
    setDeleteDialogOpen(true)
  }

  const handleVerifyConfirm = () => {
    if (selectedRecord) {
      verifyRecord({ id: selectedRecord.id, adminNotes, adminVerifiedBy: user?.name || "" })
      setSelectedRecord(null)
    }
    setVerifyDialogOpen(false)
    setAdminNotes("")
  }

  const handleDeleteConfirm = async () => {
    if (!selectedRecord || !user) return

    setIsDeleting(true)
    try {
      const token = localStorage.getItem('auth-token')
      if (!token) {
        toast.error("Authentication Error", { description: "Please log in again to perform this action." })
        return
      }

      const data = await apiClient.delete<any>(`/maintenance/records/${selectedRecord.id}`)

      if (data.success) {
        toast.success("Record Deleted", { description: `Maintenance record for ${selectedRecord.assetName} has been deleted successfully.` })
        setDeleteDialogOpen(false)
        setSelectedRecord(null)
        // Refresh the records list
        invalidateMaintenance()
      } else {
        toast.error("Delete Failed", { description: data.message || "Failed to delete maintenance record." })
      }
    } catch (error) {
      console.error('Error deleting maintenance record:', error)
      toast.error("Delete Failed", { description: error instanceof ApiError
          ? (error.body?.message || "Failed to delete maintenance record.")
          : "An error occurred while deleting the maintenance record." })
    } finally {
      setIsDeleting(false)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed": return "default"
      case "partially_completed": return "secondary"
      case "failed": return "destructive"
      default: return "outline"
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "completed": return <CheckCircle className="h-4 w-4" />
      case "partially_completed": return <Clock className="h-4 w-4" />
      case "failed": return <XCircle className="h-4 w-4" />
      default: return <Clock className="h-4 w-4" />
    }
  }

  // audit 2.3: consolidated onto the canonical app-wide format (MMM dd, yyyy)
  const formatDate = (dateString: string) => fmtDate(dateString)

  const formatTime = (timeString: string) => {
    return new Date(`2000-01-01T${timeString}`).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  const getCompletionStats = (record: MaintenanceRecord) => {
    const totalItems = record.partsStatus.reduce((sum, part) => sum + part.checklistItems.length, 0)
    const completedItems = record.partsStatus.reduce((sum, part) => 
      sum + part.checklistItems.filter(item => item.completed).length, 0
    )
    return { total: totalItems, completed: completedItems, percentage: totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0 }
  }

  if (isLoading) {
    return (
      <Card className="glass-card"
      >
        <CardContent className="flex items-center justify-center py-10">
          <LoadingSpinner />
        </CardContent>
      </Card>
    )
  }

  if (records.length === 0) {
    return (
      <Card className="glass-card"
      >
        <CardContent className="text-center py-10">
          <MessageSquare className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
          <h3 className="text-lg font-medium mb-2">No maintenance records found</h3>
          <p className="text-muted-foreground">
            Maintenance records will appear here once maintenance activities are completed.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <Card className="glass-card"
      >
        <CardHeader>
          <CardTitle>Maintenance Records</CardTitle>
          <CardDescription>
            View and verify completed maintenance activities
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="glass-table overflow-x-auto rounded-lg">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Asset</TableHead>
                <TableHead>Technician</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Verified</TableHead>
                {/* <TableHead>Completion</TableHead> */}
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {records.map((record) => {
                const stats = getCompletionStats(record)
                return (
                  <TableRow 
                    key={record.id} 
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => handleDetailClick(record)}
                  >
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div>
                          <p className="font-medium">{record.assetName}</p>
                          <div className="flex items-center gap-2">
                            <p className="text-sm text-muted-foreground">{record.department}</p>
                            {record.isOpenTicket && (
                              <Badge variant="outline" className="text-green-700 border-green-300 bg-green-50 text-xs">
                                Open Access
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-muted-foreground" />
                        <span>{record.technician}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-muted-foreground" />
                        <span>{formatDate(record.completedDate)}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4 text-muted-foreground" />
                        <span>{formatDuration(record.actualDuration, 'short')}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {getStatusIcon(record.status)}
                        <Badge variant={getStatusColor(record.status)}>
                          {record.status.replace('_', ' ')}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell>
                      {record.adminVerified ? (
                        <Badge variant="default">
                          <Shield className="mr-1 h-3 w-3" />
                          Verified
                        </Badge>
                      ) : (
                        <Badge variant="outline">Pending</Badge>
                      )}
                    </TableCell>
                    {/* <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="text-sm">
                          {stats.completed}/{stats.total}
                        </div>
                        <Badge variant="outline">
                          {stats.percentage}%
                        </Badge>
                      </div>
                    </TableCell> */}
                    <TableCell className="text-right">
                      <div onClick={(e) => e.stopPropagation()}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0">
                              <span className="sr-only">Open menu</span>
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={(e) => {
                              e.stopPropagation();
                              handleDetailClick(record);
                            }}>
                              <Eye className="mr-2 h-4 w-4" />
                              View Details
                            </DropdownMenuItem>
                            {isAdmin && !record.adminVerified && (
                              <DropdownMenuItem onClick={(e) => {
                                e.stopPropagation();
                                handleVerifyClick(record);
                              }}>
                                <Shield className="mr-2 h-4 w-4" />
                                Verify Record
                              </DropdownMenuItem>
                            )}
                            {isSuperAdmin && (
                              <DropdownMenuItem 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteClick(record);
                                }}
                                className="text-destructive focus:text-destructive"
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete Record
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          </div>
        </CardContent>
      </Card>

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex justify-center mt-6">
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious 
                  href="#"
                  onClick={(e) => {
                    e.preventDefault()
                    if (pagination.hasPrevious && onPageChange) {
                      onPageChange(pagination.currentPage - 1)
                    }
                  }}
                  className={!pagination.hasPrevious ? "pointer-events-none opacity-50" : "cursor-pointer"}
                />
              </PaginationItem>
              
              {/* Page numbers */}
              {Array.from({ length: Math.min(5, pagination.totalPages) }, (_, i) => {
                let pageNum
                if (pagination.totalPages <= 5) {
                  pageNum = i + 1
                } else if (pagination.currentPage <= 3) {
                  pageNum = i + 1
                } else if (pagination.currentPage >= pagination.totalPages - 2) {
                  pageNum = pagination.totalPages - 4 + i
                } else {
                  pageNum = pagination.currentPage - 2 + i
                }
                
                return (
                  <PaginationItem key={pageNum}>
                    <PaginationLink
                      href="#"
                      onClick={(e) => {
                        e.preventDefault()
                        if (onPageChange) {
                          onPageChange(pageNum)
                        }
                      }}
                      isActive={pagination.currentPage === pageNum}
                      className="cursor-pointer"
                    >
                      {pageNum}
                    </PaginationLink>
                  </PaginationItem>
                )
              })}
              
              {pagination.totalPages > 5 && pagination.currentPage < pagination.totalPages - 2 && (
                <PaginationItem>
                  <PaginationEllipsis />
                </PaginationItem>
              )}
              
              <PaginationItem>
                <PaginationNext 
                  href="#"
                  onClick={(e) => {
                    e.preventDefault()
                    if (pagination.hasNext && onPageChange) {
                      onPageChange(pagination.currentPage + 1)
                    }
                  }}
                  className={!pagination.hasNext ? "pointer-events-none opacity-50" : "cursor-pointer"}
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </div>
      )}

      {/* Verification Dialog */}
      <Dialog open={verifyDialogOpen} onOpenChange={setVerifyDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Verify Maintenance Record</DialogTitle>
            <DialogDescription>
              Review and verify the maintenance work completed by {selectedRecord?.technician}
            </DialogDescription>
          </DialogHeader>
          
          {selectedRecord && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <strong>Asset:</strong> {selectedRecord.assetName}
                </div>
                <div>
                  <strong>Date:</strong> {formatDate(selectedRecord.completedDate)}
                </div>
                <div>
                  <strong>Duration:</strong> {selectedRecord.actualDuration.toFixed(1)} hours
                </div>
                <div>
                  <strong>Status:</strong> {selectedRecord.status.replace('_', ' ')}
                </div>
              </div>
              
              {selectedRecord.notes && (
                <div>
                  <strong>Technician Notes:</strong>
                  <p className="text-sm text-muted-foreground mt-1">{selectedRecord.notes}</p>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="adminNotes">Admin Verification Notes</Label>
                <Textarea
                  id="adminNotes"
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="Add verification notes or feedback..."
                  rows={3}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setVerifyDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleVerifyConfirm}>
              <Shield className="mr-2 h-4 w-4" />
              Verify Record
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-destructive" />
              Delete Maintenance Record
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this maintenance record? This action cannot be undone.
              <br /><br />
              <strong>Record Details:</strong>
              <br />
              • Asset: {selectedRecord?.assetName}
              <br />
              • Technician: {selectedRecord?.technician}
              <br />
              • Date: {selectedRecord?.completedDate ? formatDate(selectedRecord.completedDate) : 'N/A'}
              <br />
              • Status: {selectedRecord?.status}
              <br /><br />
              <span className="text-destructive font-semibold">
                This deletion will be logged in the activity log for audit purposes.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2" />
                  Deleting...
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete Record
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Detail Dialog - Enhanced with Checklist and History */}
      <MaintenanceRecordDetail 
        record={selectedRecord}
        isOpen={detailDialogOpen}
        onClose={() => setDetailDialogOpen(false)}
      />
    </>
  )
}
