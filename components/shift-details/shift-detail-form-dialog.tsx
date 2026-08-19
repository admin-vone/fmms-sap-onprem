"use client"

import type { Dispatch, SetStateAction } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Command, CommandEmpty, CommandInput, CommandItem } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Users, Check } from "lucide-react"
import { cn } from "@/lib/utils"
import type { ShiftDetail } from "@/types/shift-detail"

interface ShiftDetailFormDialogProps {
  isDialogOpen: boolean
  handleDialogClose: (open: boolean) => void
  selectedShiftDetail: ShiftDetail | null
  isSuperAdmin: boolean
  formSelectedDepartment: string
  handleDepartmentChange: (dept: string) => void
  departments: any[]
  employeeName: string
  showEmployeeDropdown: boolean
  setShowEmployeeDropdown: Dispatch<SetStateAction<boolean>>
  employees: any[]
  handleEmployeeChange: (employeeId: string) => void
  selectedEmployeeId: string
  email: string
  phone: string
  department: string
  user: any
  location: string
  setLocation: Dispatch<SetStateAction<string>>
  locations: any[]
  supervisor: string
  setSupervisor: Dispatch<SetStateAction<string>>
  shiftType: "day" | "night" | "rotating" | "on-call"
  handleShiftTypeChange: (value: "day" | "night" | "rotating" | "on-call") => void
  shiftStartTime: string
  setShiftStartTime: Dispatch<SetStateAction<string>>
  shiftEndTime: string
  setShiftEndTime: Dispatch<SetStateAction<string>>
  workDays: string[]
  handleWorkDayToggle: (day: string) => void
  joinDate: string
  setJoinDate: Dispatch<SetStateAction<string>>
  status: "active" | "inactive" | "on-leave"
  setStatus: Dispatch<SetStateAction<"active" | "inactive" | "on-leave">>
  handleSubmit: () => Promise<void>
  createMutation: any
  updateMutation: any
  SHIFT_TYPES: { value: string; label: string }[]
  WORK_DAYS: string[]
}

export function ShiftDetailFormDialog({
  isDialogOpen,
  handleDialogClose,
  selectedShiftDetail,
  isSuperAdmin,
  formSelectedDepartment,
  handleDepartmentChange,
  departments,
  employeeName,
  showEmployeeDropdown,
  setShowEmployeeDropdown,
  employees,
  handleEmployeeChange,
  selectedEmployeeId,
  email,
  phone,
  department,
  user,
  location,
  setLocation,
  locations,
  supervisor,
  setSupervisor,
  shiftType,
  handleShiftTypeChange,
  shiftStartTime,
  setShiftStartTime,
  shiftEndTime,
  setShiftEndTime,
  workDays,
  handleWorkDayToggle,
  joinDate,
  setJoinDate,
  status,
  setStatus,
  handleSubmit,
  createMutation,
  updateMutation,
  SHIFT_TYPES,
  WORK_DAYS,
}: ShiftDetailFormDialogProps) {
  return (
        <Dialog open={isDialogOpen} onOpenChange={handleDialogClose}>
          <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto ">
            <DialogHeader>
              <DialogTitle>{selectedShiftDetail ? "Edit" : "Add New"} Shift Detail</DialogTitle>
              <DialogDescription>
                {selectedShiftDetail
                  ? "Update the shift details for this employee."
                  : "Add shift information for a new employee."}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              {isSuperAdmin ? (
                // Super Admin: Cascading Department → Employee selection
                <div className="grid gap-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="selectedDepartment">Department *</Label>
                      <Select value={formSelectedDepartment} onValueChange={handleDepartmentChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select department" />
                        </SelectTrigger>
                        <SelectContent>
                          {departments.map((dept) => (
                            <SelectItem key={dept.id} value={dept.name}>
                              {dept.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="selectedEmployee">Employee *</Label>
                      <div className="relative">
                        <Input
                          value={employeeName || ""}
                          placeholder={formSelectedDepartment ? "Search employee" : "Select department first"}
                          disabled={!formSelectedDepartment}
                          readOnly
                          className="cursor-pointer"
                          onClick={() => formSelectedDepartment && setShowEmployeeDropdown(true)}
                        />
                        {formSelectedDepartment && employees.length > 0 && (
                          <Popover open={showEmployeeDropdown} onOpenChange={setShowEmployeeDropdown}>
                            <PopoverTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="absolute right-1 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0"
                                type="button"
                                onClick={() => setShowEmployeeDropdown(true)}
                              >
                                <Users className="h-4 w-4" />
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-full p-0" align="end">
                              <Command className="w-full">
                                <CommandInput placeholder="Search employees..." />
                                <CommandEmpty>
                                  {employees.length === 0 ? "No employees found in this department" : "No employees match your search."}
                                </CommandEmpty>
                                <div className="max-h-[200px] overflow-y-auto p-1">
                                  {employees.map((emp) => (
                                    <CommandItem
                                      key={emp.id}
                                      value={emp.name}
                                      onSelect={() => {
                                        handleEmployeeChange(emp.employeeId || emp.id);
                                        setShowEmployeeDropdown(false);
                                      }}
                                      className="py-2 cursor-pointer hover:bg-accent"
                                    >
                                      <Check
                                        className={cn(
                                          "mr-2 h-4 w-4",
                                          selectedEmployeeId === (emp.employeeId || emp.id) ? "opacity-100" : "opacity-0"
                                        )}
                                      />
                                      <div className="flex flex-col">
                                        <span>{emp.name}</span>
                                        <span className="text-xs text-muted-foreground">{emp.role} - {emp.email}</span>
                                      </div>
                                    </CommandItem>
                                  ))}
                                </div>
                              </Command>
                            </PopoverContent>
                          </Popover>
                        )}
                      </div>
                      {formSelectedDepartment && employees.length === 0 && (
                        <p className="text-xs text-muted-foreground">
                          No employees found in this department
                        </p>
                      )}
                    </div>
                  </div>
                  
                  {/* Display selected employee details */}
                  {selectedEmployeeId && (
                    <div className="grid grid-cols-2 gap-4 p-3 bg-muted/50 rounded">
                      <div className="space-y-1">
                        <Label className="text-sm text-muted-foreground">Employee Name</Label>
                        <p className="text-sm font-medium">{employeeName}</p>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-sm text-muted-foreground">Email</Label>
                        <p className="text-sm">{email}</p>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-sm text-muted-foreground">Phone</Label>
                        <p className="text-sm">{phone}</p>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-sm text-muted-foreground">Department</Label>
                        <p className="text-sm">{department}</p>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                // Department Admin: Show department and employees from user's department only
                <div className="grid gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="userDepartment">Department</Label>
                    <Input
                      id="userDepartment"
                      value={user?.department || ""}
                      disabled
                      className="bg-muted"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="selectedEmployee">Employee *</Label>
                    <div className="relative">
                      <Input
                        value={employeeName || ""}
                        placeholder="Type employee name or click to search..."
                        readOnly
                        className="cursor-pointer"
                        onClick={() => setShowEmployeeDropdown(true)}
                      />
                      {employees.length > 0 && (
                        <Popover open={showEmployeeDropdown} onOpenChange={setShowEmployeeDropdown}>
                          <PopoverTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="absolute right-1 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0"
                              type="button"
                              onClick={() => setShowEmployeeDropdown(true)}
                            >
                              <Users className="h-4 w-4" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-full p-0" align="end">
                            <Command className="w-full">
                              <CommandInput placeholder="Search employees..." />
                              <CommandEmpty>
                                {employees.length === 0 ? "No employees found in your department" : "No employees match your search."}
                              </CommandEmpty>
                              <div className="max-h-[200px] overflow-y-auto p-1">
                                {employees.map((emp) => (
                                  <CommandItem
                                    key={emp.id}
                                    value={emp.name}
                                    onSelect={() => {
                                      handleEmployeeChange(emp.employeeId || emp.id);
                                      setShowEmployeeDropdown(false);
                                    }}
                                    className="py-2 cursor-pointer hover:bg-accent"
                                  >
                                    <Check
                                      className={cn(
                                        "mr-2 h-4 w-4",
                                        selectedEmployeeId === (emp.employeeId || emp.id) ? "opacity-100" : "opacity-0"
                                      )}
                                    />
                                    <div className="flex flex-col">
                                      <span>{emp.name}</span>
                                      <span className="text-xs text-muted-foreground">{emp.role} - {emp.email}</span>
                                    </div>
                                  </CommandItem>
                                ))}
                              </div>
                            </Command>
                          </PopoverContent>
                        </Popover>
                      )}
                    </div>
                    {employees.length === 0 && (
                      <p className="text-xs text-muted-foreground">
                        No employees found in your department
                      </p>
                    )}
                  </div>
                  
                  {/* Display selected employee details */}
                  {selectedEmployeeId && (
                    <div className="grid grid-cols-2 gap-4 p-3 bg-muted/50 rounded">
                      <div className="space-y-1">
                        <Label className="text-sm text-muted-foreground">Employee Name</Label>
                        <p className="text-sm font-medium">{employeeName}</p>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-sm text-muted-foreground">Email</Label>
                        <p className="text-sm">{email}</p>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-sm text-muted-foreground">Phone</Label>
                        <p className="text-sm">{phone}</p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="location">Location</Label>
                  <Select value={location} onValueChange={setLocation}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select location" />
                    </SelectTrigger>
                    <SelectContent>
                      {locations.map((loc) => (
                        <SelectItem key={loc.id} value={loc.name}>
                          {loc.name} ({loc.type})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="supervisor">Supervisor</Label>
                  <Input
                    id="supervisor"
                    value={supervisor}
                    onChange={(e) => setSupervisor(e.target.value)}
                    placeholder={selectedEmployeeId ? "Auto-populated based on role" : "Enter supervisor name"}
                    className={supervisor && selectedEmployeeId ? "bg-teal-50 border-teal-200" : ""}
                  />
                  {supervisor && selectedEmployeeId && (
                    <p className="text-xs text-teal-600">
                      Auto-assigned department head. You can edit if needed.
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="shiftType">Shift Type</Label>
                  <Select value={shiftType} onValueChange={(value: any) => handleShiftTypeChange(value)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select shift type" />
                    </SelectTrigger>
                    <SelectContent>
                      {SHIFT_TYPES.map((shift) => (
                        <SelectItem key={shift.value} value={shift.value}>
                          {shift.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Selecting a shift type will auto-fill the time range.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="shiftStartTime">Start Time *</Label>
                  <Input
                    id="shiftStartTime"
                    type="time"
                    value={shiftStartTime}
                    onChange={(e) => setShiftStartTime(e.target.value)} 
                  />
                  <p className="text-xs text-muted-foreground">
                    Auto-filled based on shift type. You can edit if needed.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="shiftEndTime">End Time *</Label>
                  <Input
                    id="shiftEndTime"
                    type="time"
                    value={shiftEndTime}
                    onChange={(e) => setShiftEndTime(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    Auto-filled based on shift type. You can edit if needed.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Work Days</Label>
                <div className="flex flex-wrap gap-2">
                  {WORK_DAYS.map((day) => (
                    <Button
                      key={day}
                      type="button"
                      variant={workDays.includes(day) ? "default" : "outline"}
                      size="sm"
                      onClick={() => handleWorkDayToggle(day)}
                    >
                      {day.slice(0, 3)}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="joinDate">Join Date</Label>
                  <Input
                    id="joinDate"
                    type="date"
                    value={joinDate}
                    onChange={(e) => setJoinDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="status">Status</Label>
                <Select value={status} onValueChange={(value: any) => setStatus(value)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                    <SelectItem value="on-leave">On Leave</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => handleDialogClose(false)}>
                Cancel
              </Button>
              <Button 
                type="submit" 
                onClick={handleSubmit}
                disabled={createMutation.isPending || updateMutation.isPending}
              >
                {createMutation.isPending || updateMutation.isPending ? 'Saving...' : 'Save Shift Detail'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
  )
}
