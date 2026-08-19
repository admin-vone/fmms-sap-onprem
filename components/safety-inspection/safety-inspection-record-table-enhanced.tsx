'use client';

import dynamic from 'next/dynamic'
import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { MoreHorizontal, CheckCircle, XCircle, Clock, User, Calendar, Eye, Shield, MessageSquare, History, Edit, AlertCircle } from "lucide-react"
import { LoadingSpinner } from "@/components/loading-spinner"
import { SafetyInspectionScheduleDetail } from "./safety-inspection-schedule-detail"
// Lazy: opened on user action, so it must not sit in this route's first-load bundle.
const SafetyInspectionRecordDetail = dynamic(() => import("./safety-inspection-record-detail").then(m => m.SafetyInspectionRecordDetail), { ssr: false })
import { VerificationTroubleshooting } from "./verification-troubleshooting"
import { useSafetyInspectionStore } from "@/stores/safety-inspection-store"
import { useVerifySafetyRecord } from "@/hooks/use-safety-inspection"
import { useAuthStore } from "@/stores/auth-store"
import type { SafetyInspectionRecord, SafetyInspectionSchedule } from "@/types/safety-inspection"
import { formatDate } from '@/lib/date-utils'
import { toast } from "sonner"
import { SafetyInspectionRecordForm } from "./safety-inspection-record-form"

interface SafetyInspectionRecordTableEnhancedProps {
  records: SafetyInspectionRecord[]
  schedules: SafetyInspectionSchedule[]
  isLoading?: boolean
  isAdmin?: boolean
}

export function SafetyInspectionRecordTableEnhanced({ records, schedules, isLoading, isAdmin }: SafetyInspectionRecordTableEnhancedProps) {
  const { user } = useAuthStore()
  const { isRecordDialogOpen, setRecordDialogOpen } = useSafetyInspectionStore()
  const { mutateAsync: verifyRecord } = useVerifySafetyRecord()
  
  const [detailDialog, setDetailDialog] = useState<{ open: boolean; schedule: SafetyInspectionSchedule | null }>({
    open: false,
    schedule: null
  })
  const [recordDetailDialog, setRecordDetailDialog] = useState<{ open: boolean; record: SafetyInspectionRecord | null }>({
    open: false,
    record: null
  })
  const [verifyDialogOpen, setVerifyDialogOpen] = useState(false)
  const [selectedRecord, setSelectedRecord] = useState<SafetyInspectionRecord | null>(null)
  const [adminNotes, setAdminNotes] = useState("")
  const [recordToEdit, setRecordToEdit] = useState<SafetyInspectionRecord | null>(null)

  const handleRecordClick = (record: SafetyInspectionRecord) => {
    // Open the record detail dialog instead of schedule detail
    setRecordDetailDialog({ open: true, record })
  }

  const handleVerifyClick = (record: SafetyInspectionRecord) => {
    setSelectedRecord(record)
    setAdminNotes("")
    setVerifyDialogOpen(true)
  }

  const handleVerifyConfirm = async () => {
    if (selectedRecord) {
      try {
        await verifyRecord({ id: selectedRecord.id, adminNotes, adminVerifiedBy: user?.name })
        setSelectedRecord(null)
        setVerifyDialogOpen(false)
        setAdminNotes("")
        toast.success("Record Verified", { description: "Safety inspection record has been successfully verified." })
      } catch (error: any) {
        // Show the API error message to the user
        const errorMessage = error?.message || "Failed to verify safety inspection record"
        toast.error("Verification Failed", { description: errorMessage })
        console.error('Verification error:', error)
      }
    }
  }

  const handleEditClick = (record: SafetyInspectionRecord) => {
    // `setEditDialogOpen` was a LOCAL useState that nothing in this file ever rendered, so "Edit
    // Record" set a flag and produced no dialog, no toast and no error — a pure silent no-op. The
    // record form is bound to the STORE's `isRecordDialogOpen` (safety-inspection-record-form.tsx:495),
    // which is the flag that has to move. The form already supports `mode="edit"`; it was simply
    // never rendered in that mode.
    setRecordToEdit(record)
    setRecordDialogOpen(true)
  }

  // Mounted only while a record is selected, so this never competes with the CREATE form for the
  // single shared `isRecordDialogOpen` flag. Cleared when the dialog closes.
  useEffect(() => {
    if (!isRecordDialogOpen && recordToEdit) setRecordToEdit(null)
  }, [isRecordDialogOpen, recordToEdit])

  const scheduleForRecord = recordToEdit
    ? schedules.find((s) => s.id === recordToEdit.scheduleId) ?? null
    : null

  const canEditRecord = (record: SafetyInspectionRecord) => {
    if (!user) return false
    // Super admin and department admin can edit any record in their department
    if (user.accessLevel === 'super_admin') return true
    if (user.accessLevel === 'department_admin' && record.department === user.department) return true
    // Inspector can edit their own non-verified records
    if (record.inspectorId === user.id && !record.adminVerified) return true
    return false
  }

  // Helper functions
  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed": return "default"
      case "partially_completed": return "secondary"
      case "failed": return "destructive"
      case "in_progress": return "secondary"
      default: return "outline"
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "completed": return <CheckCircle className="h-4 w-4" />
      case "partially_completed": return <Clock className="h-4 w-4" />
      case "failed": return <XCircle className="h-4 w-4" />
      case "in_progress": return <Clock className="h-4 w-4" />
      default: return <Clock className="h-4 w-4" />
    }
  }

  const getComplianceColor = (complianceStatus: string) => {
    switch (complianceStatus) {
      case "compliant": return "bg-green-100 text-green-800 border-green-200"
      case "non_compliant": return "bg-red-100 text-red-800 border-red-200"
      case "requires_attention": return "bg-yellow-100 text-yellow-800 border-yellow-200"
      default: return "bg-gray-100 text-foreground border-border"
    }
  }

  const canVerifyRecord = (record: SafetyInspectionRecord) => {
    if (!isAdmin) return false
    return record.status === 'completed' && !record.adminVerified
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-6">
        <LoadingSpinner />
      </div>
    )
  }

  return (
    <>
      <Card className="glass-card"
      >
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              Safety Inspection Records
            </div>
            {isAdmin && (
              <VerificationTroubleshooting />
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {records.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Shield className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>No safety inspection records found</p>
            </div>
          ) : (
            <div className="glass-table overflow-x-auto rounded-lg">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Asset & Date</TableHead>
                    <TableHead>Inspector</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Compliance</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Verification</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {records.map((record) => (
                    <TableRow key={record.id} className="cursor-pointer hover:bg-muted/50">
                      <TableCell>
                        <div>
                          <div className="font-medium">{record.assetName}</div>
                          <div className="text-sm text-muted-foreground">
                            {formatDate(record.completedDate)}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-2">
                          <User className="h-4 w-4 text-muted-foreground" />
                          <span>{record.inspector}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-2">
                          <Clock className="h-4 w-4 text-muted-foreground" />
                          <span>{record.actualDuration.toFixed(1)}h</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-2">
                          {getStatusIcon(record.status)}
                          <Badge variant={getStatusColor(record.status)}>
                            {record.status.replace('_', ' ')}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge className={getComplianceColor(record.complianceStatus)}>
                          {record.complianceStatus.replace('_', ' ')}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-2">
                          <Progress value={record.overallComplianceScore} className="w-16" />
                          <span className="text-sm font-medium">{record.overallComplianceScore}%</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {record.adminVerified ? (
                          <div className="flex flex-col space-y-1">
                            <Badge variant="outline" className="bg-green-100 text-green-800 border-green-200">
                              <Shield className="h-3 w-3 mr-1" />
                              Verified
                            </Badge>
                            <div className="text-xs text-muted-foreground">
                              by {record.adminVerifiedByName || record.adminVerifiedBy || 'Unknown'}
                            </div>
                          </div>
                        ) : record.status === 'completed' ? (
                          <Badge variant="outline" className="bg-orange-100 text-orange-800 border-orange-200">
                            Pending
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="bg-gray-100 text-foreground border-border">
                            N/A
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleRecordClick(record)}>
                              <Eye className="mr-2 h-4 w-4" />
                              View Details
                            </DropdownMenuItem>
                            
                            {canEditRecord(record) && (
                              <DropdownMenuItem 
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleEditClick(record)
                                }}
                                className="text-teal-600 focus:text-teal-600"
                              >
                                <Edit className="mr-2 h-4 w-4" />
                                Edit Record
                              </DropdownMenuItem>
                            )}
                            
                            {canVerifyRecord(record) && (
                              <DropdownMenuItem 
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleVerifyClick(record)
                                }}
                                className="text-green-600 focus:text-green-600"
                              >
                                <Shield className="mr-2 h-4 w-4" />
                                Verify Record
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Verification Dialog */}
      <Dialog open={verifyDialogOpen} onOpenChange={setVerifyDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Verify Safety Inspection Record</DialogTitle>
            <DialogDescription>
              Review and verify the safety inspection completed by {selectedRecord?.inspector}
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
                <div>
                  <strong>Compliance Score:</strong> {selectedRecord.overallComplianceScore}%
                </div>
                <div>
                  <strong>Compliance Status:</strong> {selectedRecord.complianceStatus.replace('_', ' ')}
                </div>
                {selectedRecord.reasonForDue && (
                  <div className="col-span-2 mt-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                    <strong className="text-red-700 flex items-center gap-2">
                       <AlertCircle className="h-4 w-4" />
                       Overdue Reason:
                    </strong>
                    <p className="text-sm text-red-600 mt-1">{selectedRecord.reasonForDue}</p>
                  </div>
                )}
              </div>

              {selectedRecord.notes && (
                <div>
                  <strong>Inspector Notes:</strong>
                  <p className="text-sm text-muted-foreground mt-1">{selectedRecord.notes}</p>
                </div>
              )}

              {selectedRecord.violations && selectedRecord.violations.length > 0 && (
                <div>
                  <strong>Violations ({selectedRecord.violations.length}):</strong>
                  <div className="mt-2 space-y-2">
                    {selectedRecord.violations.map((violation, index) => (
                      <div key={index} className="p-2 bg-red-50 rounded border border-red-200">
                        <div className="text-sm font-medium text-red-800">{violation.description}</div>
                        <div className="text-xs text-red-600">
                          Risk: {violation.riskLevel} • Status: {violation.status}
                        </div>
                      </div>
                    ))}
                  </div>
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
            <Button onClick={handleVerifyConfirm} className="bg-green-600 hover:bg-green-700">
              <Shield className="mr-2 h-4 w-4" />
              Verify Record
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Record Dialog */}
      {recordToEdit && (
        <SafetyInspectionRecordForm
          trigger={<div />}
          schedule={scheduleForRecord}
          record={recordToEdit}
          mode="edit"
        />
      )}

      {/* Schedule Detail Dialog */}
      <SafetyInspectionScheduleDetail
        schedule={detailDialog.schedule}
        isOpen={detailDialog.open}
        onClose={() => setDetailDialog({ open: false, schedule: null })}
      />

      {/* Record Detail Dialog */}
      <SafetyInspectionRecordDetail
        record={recordDetailDialog.record}
        isOpen={recordDetailDialog.open}
        onClose={() => setRecordDetailDialog({ open: false, record: null })}
      />
    </>
  )
}
