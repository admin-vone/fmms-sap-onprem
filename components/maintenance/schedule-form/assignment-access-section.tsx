import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Command, CommandEmpty, CommandInput, CommandItem } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Users, Check, X, ChevronsUpDown } from "lucide-react"
import { cn } from "@/lib/utils"
import type { Dispatch, SetStateAction } from "react"
import type { ScheduleFormData } from "./types"

/** Assignment & access (open-ticket toggle + dept/users comboboxes). Verbatim from maintenance-schedule-form.tsx (P8). */
interface AssignmentAccessSectionProps {
  formData: ScheduleFormData
  setFormData: Dispatch<SetStateAction<ScheduleFormData>>
  openAssignedDepartment: boolean
  setOpenAssignedDepartment: Dispatch<SetStateAction<boolean>>
  openAssignedUsers: boolean
  setOpenAssignedUsers: Dispatch<SetStateAction<boolean>>
  departmentsData: any
  isLoadingDepartments: boolean
  assignedEmployeesData: any
  isLoadingAssignedEmployees: boolean
  handleAssignedDepartmentChange: (department: string) => void
  handleAssignedUsersChange: (users: string[]) => void
}

export function AssignmentAccessSection({ formData, setFormData, openAssignedDepartment, setOpenAssignedDepartment, openAssignedUsers, setOpenAssignedUsers, departmentsData, isLoadingDepartments, assignedEmployeesData, isLoadingAssignedEmployees, handleAssignedDepartmentChange, handleAssignedUsersChange }: AssignmentAccessSectionProps) {
  return (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Assignment & Access
              </CardTitle>
              <CardDescription>Assign this maintenance schedule to specific department or users (optional)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Open Ticket Toggle */}
              <div className="space-y-2">
                <Label htmlFor="isOpenTicket" className="flex items-center gap-2">
                  <Switch
                    id="isOpenTicket"
                    checked={formData.isOpenTicket}
                    onCheckedChange={(checked) => setFormData(prev => ({ 
                      ...prev, 
                      isOpenTicket: checked,
                      assignedUsers: checked ? [] : prev.assignedUsers // Clear users when open ticket is enabled
                    }))}
                  />
                  Department-Specific Open Ticket
                </Label>
                <p className="text-xs text-muted-foreground">
                  {formData.isOpenTicket ? 'Any user in the assigned department can access this maintenance schedule' : 'Only specific assigned users can access'}
                </p>
              </div>

              {/* Assigned Department - Show when open ticket is enabled for department-specific access */}
              {formData.isOpenTicket && (
                <div className="space-y-2">
                  <Label htmlFor="assignedDepartment">Assigned Department</Label>
                  <Popover open={openAssignedDepartment} onOpenChange={setOpenAssignedDepartment}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        className="w-full justify-between"
                        disabled={isLoadingDepartments}
                      >
                        {!formData.assignedDepartment ? (
                          "Select department..."
                        ) : (
                          formData.assignedDepartment
                        )}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-full p-0">
                      <Command>
                        <CommandInput placeholder="Search departments..." />
                        <CommandEmpty>No departments found.</CommandEmpty>
                        {departmentsData?.data?.departments?.map((dept: any) => {
                          const isSelected = formData.assignedDepartment === dept.name
                          return (
                            <CommandItem
                              key={dept.id}
                              value={dept.name}
                              onSelect={() => {
                                handleAssignedDepartmentChange(dept.name)
                                setOpenAssignedDepartment(false)
                              }}
                            >
                              <Check 
                                className={cn(
                                  "mr-2 h-4 w-4",
                                  isSelected ? "opacity-100" : "opacity-0"
                                )} 
                              />
                              {dept.name}
                            </CommandItem>
                          )
                        })}
                      </Command>
                    </PopoverContent>
                  </Popover>
                  
                  <p className="text-xs text-muted-foreground">
                    Select the department that should be assigned to this maintenance schedule
                  </p>
                </div>
              )}

              {/* Assigned Users - Only show if NOT open ticket (for user-specific assignments) */}
              {!formData.isOpenTicket && (
                <div className="space-y-2">
                  <Label htmlFor="assignedUsers">Assigned Users</Label>
                  <Popover open={openAssignedUsers} onOpenChange={setOpenAssignedUsers}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        className="w-full justify-between"
                        disabled={isLoadingAssignedEmployees || !formData.assignedDepartment}
                      >
                        {formData.assignedUsers.length === 0 ? (
                          !formData.assignedDepartment 
                            ? "Select department first"
                            : isLoadingAssignedEmployees 
                            ? "Loading employees..." 
                            : "Select users..."
                        ) : (
                          <div className="flex flex-wrap gap-1 max-w-[300px]">
                            {formData.assignedUsers.slice(0, 2).map((user) => (
                              <Badge key={user} variant="secondary" className="text-xs">
                                {user}
                              </Badge>
                            ))}
                            {formData.assignedUsers.length > 2 && (
                              <Badge variant="secondary" className="text-xs">
                                +{formData.assignedUsers.length - 2} more
                              </Badge>
                            )}
                          </div>
                        )}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-full p-0">
                      <Command>
                        <CommandInput placeholder="Search employees..." />
                        <CommandEmpty>No employees found.</CommandEmpty>
                        {assignedEmployeesData?.data?.employees?.map((employee: any) => {
                          const isSelected = formData.assignedUsers.includes(employee.name)
                          return (
                            <CommandItem
                              key={employee.id}
                              value={employee.name}
                              onSelect={() => {
                                if (isSelected) {
                                  // Remove user
                                  handleAssignedUsersChange(
                                    formData.assignedUsers.filter(u => u !== employee.name)
                                  )
                                } else {
                                  // Add user
                                  handleAssignedUsersChange([...formData.assignedUsers, employee.name])
                                }
                              }}
                            >
                              <Check 
                                className={cn(
                                  "mr-2 h-4 w-4",
                                  isSelected ? "opacity-100" : "opacity-0"
                                )} 
                              />
                              <div className="flex flex-col">
                                <span>{employee.name}</span>
                                <span className="text-xs text-muted-foreground">{employee.role} • {employee.department}</span>
                              </div>
                            </CommandItem>
                          )
                        })}
                      </Command>
                    </PopoverContent>
                  </Popover>
                  
                  {/* Show selected users as removable badges */}
                  {formData.assignedUsers.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {formData.assignedUsers.map((user) => (
                        <Badge key={user} variant="secondary" className="text-xs">
                          {user}
                          <button
                            type="button"
                            onClick={() => handleAssignedUsersChange(
                              formData.assignedUsers.filter(u => u !== user)
                            )}
                            className="ml-1 hover:bg-destructive hover:text-destructive-foreground rounded-full"
                            title={`Remove ${user}`}
                            aria-label={`Remove ${user} user`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  )}
                  
                  <p className="text-xs text-muted-foreground">
                    Select users from assigned department to receive notifications
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
  )
}
