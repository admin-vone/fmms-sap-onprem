import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Command, CommandEmpty, CommandInput, CommandItem } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Plus, X, AlertCircle, Users, Check } from "lucide-react"
import { cn } from "@/lib/utils"
import type { AssetEditFormData, EmployeeOption } from "./types"

interface PersonnelTabProps {
  formData: AssetEditFormData
  user: any
  employees: EmployeeOption[]
  isLoadingEmployees: boolean
  employeesError: any
  hasEmployeesError: boolean
  isValidDepartment: boolean
  selectedDepartment: string | undefined
  shouldShowEmployeesNotFound: boolean
  showEmployeeDropdowns: Record<number, boolean>
  setShowEmployeeDropdowns: React.Dispatch<React.SetStateAction<Record<number, boolean>>>
  addPersonnel: () => void
  removePersonnel: (index: number) => void
  updatePersonnel: (index: number, field: string, value: any) => void
  toggleEmployeeDropdown: (index: number) => void
  handleEmployeeSelect: (index: number, employee: EmployeeOption) => void
}

export function PersonnelTab({
  formData,
  user,
  employees,
  isLoadingEmployees,
  employeesError,
  hasEmployeesError,
  isValidDepartment,
  selectedDepartment,
  shouldShowEmployeesNotFound,
  showEmployeeDropdowns,
  setShowEmployeeDropdowns,
  addPersonnel,
  removePersonnel,
  updatePersonnel,
  toggleEmployeeDropdown,
  handleEmployeeSelect,
}: PersonnelTabProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          Personnel Assignment
          <Button onClick={addPersonnel} size="sm">
            <Plus className="mr-2 h-4 w-4" />
            Add Person
          </Button>
        </CardTitle>
        <CardDescription>Assign personnel responsible for this asset</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {formData.personnel.map((person: any, index: number) => (
          <Card key={person.id}>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <Badge variant="outline">Person {index + 1}</Badge>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removePersonnel(index)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor={`name-${index}`}>Name</Label>
                <div className="relative">
                  <Input
                    id={`name-${index}`}
                    placeholder="Person's name"
                    value={person.name || ''}
                    onChange={employees.length > 0 ? undefined : (e) => updatePersonnel(index, 'name', e.target.value)}
                    className="pr-10"
                    readOnly={employees.length > 0}
                    style={{ cursor: employees.length > 0 ? 'pointer' : 'text' }}
                    onClick={() => employees.length > 0 && toggleEmployeeDropdown(index)}
                  />
                  {(employees.length > 0 || isLoadingEmployees) && (
                    <Popover
                      open={showEmployeeDropdowns[index] || false}
                      onOpenChange={(open) => setShowEmployeeDropdowns(prev => ({ ...prev, [index]: open }))}
                    >
                      <PopoverTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="absolute right-1 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0"
                          type="button"
                          onClick={() => toggleEmployeeDropdown(index)}
                          disabled={isLoadingEmployees || !isValidDepartment}
                          title={
                            !isValidDepartment
                              ? "Select a department first"
                              : isLoadingEmployees
                                ? "Loading employees..."
                                : `Search employees in ${selectedDepartment}`
                          }
                        >
                          {isLoadingEmployees ? (
                            <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-current"></div>
                          ) : (
                            <Users className="h-4 w-4" />
                          )}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-full p-0" align="end">
                        <Command className="w-full">
                          <CommandInput placeholder="Search employees..." />
                          <CommandEmpty>
                            {employees.length === 0
                              ? `No employees found in ${selectedDepartment || 'this'} department`
                              : "No employees match your search."
                            }
                          </CommandEmpty>
                          <div className="max-h-[200px] overflow-y-auto p-1">
                            {employees.map((employee: EmployeeOption) => (
                              <CommandItem
                                key={employee.id}
                                value={employee.name}
                                onSelect={(selectedValue) => {
                                  // Find the employee by name to avoid closure issues
                                  const selectedEmployee = employees.find((emp: EmployeeOption) => emp.name === selectedValue)
                                  if (selectedEmployee) {
                                    handleEmployeeSelect(index, selectedEmployee)
                                  }
                                }}
                                className="py-2 cursor-pointer hover:bg-accent"
                              >
                                <Check
                                  className={cn(
                                    "mr-2 h-4 w-4",
                                    person.name === employee.name ? "opacity-100" : "opacity-0"
                                  )}
                                />
                                <div className="flex flex-col">
                                  <span>{employee.name}</span>
                                  <span className="text-xs text-muted-foreground">{employee.role} - {employee.email}</span>
                                </div>
                              </CommandItem>
                            ))}
                          </div>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  )}
                  {employees.length === 0 && !isLoadingEmployees && (
                    <div className="absolute right-1 top-1/2 transform -translate-y-1/2">
                      <AlertCircle className="h-4 w-4 text-muted-foreground" />
                    </div>
                  )}
                </div>
                {/* Enhanced status messages with better UX */}
                {isLoadingEmployees && (
                  <div className="flex items-center text-xs text-muted-foreground">
                    <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-primary mr-2"></div>
                    Loading employees for {selectedDepartment || 'department'}...
                  </div>
                )}
                {!isValidDepartment && (
                  <p className="text-xs text-yellow-600 bg-yellow-50 p-2 rounded border">
                    ⚠️ Please select a department in Basic Information to load employees
                  </p>
                )}
                {hasEmployeesError && (
                  <div className="text-xs text-red-600 bg-red-50 p-2 rounded border">
                    ❌ Error loading employees: {employeesError}
                    <button
                      type="button"
                      className="ml-2 underline text-red-700 hover:text-red-800"
                      onClick={() => window.location.reload()}
                    >
                      Retry
                    </button>
                  </div>
                )}
                {shouldShowEmployeesNotFound && (
                  <div className="text-xs text-orange-600 bg-orange-50 p-2 rounded border">
                    📝 No employees found in {selectedDepartment} department
                    {user?.accessLevel === 'super_admin' && (
                      <div className="mt-1 text-muted-foreground">
                        As super admin, you can still assign manually or create employees in this department first.
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor={`role-${index}`}>Role</Label>
                <Input
                  id={`role-${index}`}
                  placeholder="Job role"
                  value={person.role || ''}
                  onChange={employees.length > 0 && person.name ? undefined : (e) => updatePersonnel(index, 'role', e.target.value)}
                  readOnly={Boolean(employees.length > 0 && person.name)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor={`email-${index}`}>Email</Label>
                <Input
                  id={`email-${index}`}
                  type="email"
                  placeholder="email@company.com"
                  value={person.email || ''}
                  onChange={employees.length > 0 && person.name ? undefined : (e) => updatePersonnel(index, 'email', e.target.value)}
                  readOnly={Boolean(employees.length > 0 && person.name)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor={`phone-${index}`}>Phone</Label>
                <Input
                  id={`phone-${index}`}
                  placeholder="+1-555-0123"
                  value={person.phone}
                  onChange={(e) => updatePersonnel(index, 'phone', e.target.value)}
                />
              </div>
            </CardContent>
          </Card>
        ))}
        {formData.personnel.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            <AlertCircle className="mx-auto h-12 w-12 mb-4 opacity-50" />
            <p>No personnel assigned yet</p>
            <p className="text-sm">Click "Add Person" to assign someone to this asset</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
