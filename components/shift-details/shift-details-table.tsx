"use client"

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { MapPin, Mail, Phone, Clock, Users, MoreVertical, Edit, Trash2 } from "lucide-react"
import type { ShiftDetail } from "@/types/shift-detail"

interface ShiftDetailsTableProps {
  pagination: any
  hasActiveFilters: string | boolean
  shiftDetails: ShiftDetail[]
  canManageShiftDetails: boolean
  isLoading: boolean
  handleEmployeeNameClick: (shift: ShiftDetail) => Promise<void>
  getShiftTypeColor: (type: string) => string
  getStatusColor: (status: string) => string
  formatTime: (time: string) => string
  handleOpenDialog: (shiftDetail?: ShiftDetail | null) => void
  deleteMutation: any
  confirm: (options: any) => Promise<boolean>
}

export function ShiftDetailsTable({
  pagination,
  hasActiveFilters,
  shiftDetails,
  canManageShiftDetails,
  isLoading,
  handleEmployeeNameClick,
  getShiftTypeColor,
  getStatusColor,
  formatTime,
  handleOpenDialog,
  deleteMutation,
  confirm,
}: ShiftDetailsTableProps) {
  return (
    <>
      {/* Results Summary */}
      {pagination && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <div>
            Showing {((pagination.currentPage - 1) * 10) + 1} to {Math.min(pagination.currentPage * 10, pagination.totalCount)} of {pagination.totalCount} shift details
          </div>
          {hasActiveFilters && (
            <div className="text-teal-600">
              Filtered results
            </div>
          )}
        </div>
      )}

      <div className="glass-table overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Employee</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Department & Role</TableHead>
              <TableHead>Shift Details</TableHead>
              <TableHead>Work Schedule</TableHead>
              <TableHead>Supervisor</TableHead>
              <TableHead>Status</TableHead>
              {canManageShiftDetails && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shiftDetails.map((shift) => (
              <TableRow key={shift.id} className="hover:bg-muted/50 transition-colors">
                <TableCell>
                  <div className="flex items-center space-x-3">
                    <Avatar className="h-10 w-10">
                      <AvatarImage src={shift.avatar || "/placeholder.svg"} alt={shift.employeeName} />
                      <AvatarFallback>
                        {shift.employeeName
                          .split(" ")
                          .map((n) => n[0])
                          .join("")}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <div 
                        className="font-medium text-teal-700 hover:text-teal-900 cursor-pointer transition-colors"
                        onClick={() => handleEmployeeNameClick(shift)}
                        title="Click to view employee details"
                      >
                        {shift.employeeName}
                      </div>
                      <div className="text-sm text-muted-foreground flex items-center">
                        <MapPin className="mr-1 h-3 w-3" />
                        {shift.location}
                      </div>
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="space-y-1">
                    <div className="flex items-center text-sm">
                      <Mail className="mr-2 h-3 w-3" />
                      {shift.email}
                    </div>
                    <div className="flex items-center text-sm text-muted-foreground">
                      <Phone className="mr-2 h-3 w-3" />
                      {shift.phone}
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <div>
                    <div className="font-medium">{shift.department}</div>
                    <div className="text-sm text-muted-foreground">{shift.role}</div>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Badge className={getShiftTypeColor(shift.shiftType)}>
                        {shift.shiftType.charAt(0).toUpperCase() + shift.shiftType.slice(1)}
                      </Badge>
                      {(() => {
                        const today = new Date().toLocaleDateString('en-US', { weekday: 'long' });
                        const isWorkingToday = shift.workDays.includes(today);
                        return (
                          <Badge 
                            variant={isWorkingToday ? "default" : "destructive"}
                            className={isWorkingToday 
                              ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100 border-green-300" 
                              : "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-100 border-red-300"
                            }
                          >
                            {isWorkingToday ? "Present" : "Off"}
                          </Badge>
                        );
                      })()}
                    </div>
                    <div className="flex items-center text-sm text-muted-foreground">
                      <Clock className="mr-1 h-3 w-3" />
                      {formatTime(shift.shiftStartTime)} - {formatTime(shift.shiftEndTime)}
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="space-y-1">
                    <div className="text-sm font-medium">
                      {shift.workDays.length} days/week
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {shift.workDays.map(day => day.slice(0, 3)).join(", ")}
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex items-center text-sm">
                    <Users className="mr-1 h-3 w-3" />
                    {shift.supervisor}
                  </div>
                </TableCell>
                <TableCell>
                  <Badge className={getStatusColor(shift.status)}>
                    {shift.status.replace("-", " ")}
                  </Badge>
                </TableCell>
                {canManageShiftDetails && (
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0">
                          <span className="sr-only">Open menu</span>
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => handleOpenDialog(shift)}>
                          <Edit className="mr-2 h-4 w-4" />
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-red-600 hover:!text-red-600 hover:!bg-red-100"
                          disabled={deleteMutation.isPending}
                          onClick={async () => {
                            if (await confirm({
                              title: 'Delete Shift Detail',
                              description: 'Are you sure you want to delete this shift detail?',
                            })) {
                              deleteMutation.mutate({ id: shift.id })
                            }
                          }}
                        >
                          <Trash2 className="mr-2 h-4 w-4" />
                          {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {shiftDetails.length === 0 && !isLoading && (
        <p className="text-center text-muted-foreground py-8">
          {hasActiveFilters ? "No shift details found matching your filters" : "No shift details found"}
        </p>
      )}
    </>
  )
}
