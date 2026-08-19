"use client"

import type { Dispatch, SetStateAction } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Command, CommandEmpty, CommandInput, CommandItem } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Users, Check, Clock, HelpCircle } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatDuration, validateDuration, getDurationExamples } from "@/lib/duration-utils"
import type { ScheduleFormData as FormData } from "./types"

interface BasicInfoSectionProps {
  isSuperAdmin: boolean
  selectedDepartment: string
  handleDepartmentChange: (department: string) => void
  validationErrors: any
  setValidationErrors: Dispatch<SetStateAction<any>>
  departmentsData: any
  formData: FormData
  setFormData: Dispatch<SetStateAction<FormData>>
  decodeHtmlEntities: (text: string) => string
  user: any
  handleAssetChange: (assetId: string) => void
  isLoadingAssets: boolean
  assetsData: any
  durationInput: string
  setDurationInput: Dispatch<SetStateAction<string>>
  isLoadingLocations: boolean
  locationsData: any
  showInspectorDropdown: boolean
  setShowInspectorDropdown: Dispatch<SetStateAction<boolean>>
  employeesData: any
}

export function BasicInfoSection({
  isSuperAdmin,
  selectedDepartment,
  handleDepartmentChange,
  validationErrors,
  setValidationErrors,
  departmentsData,
  formData,
  setFormData,
  decodeHtmlEntities,
  user,
  handleAssetChange,
  isLoadingAssets,
  assetsData,
  durationInput,
  setDurationInput,
  isLoadingLocations,
  locationsData,
  showInspectorDropdown,
  setShowInspectorDropdown,
  employeesData,
}: BasicInfoSectionProps) {
  return (
          <div className="grid grid-cols-2 gap-4">
            {/* Department Selection */}
            <div className="space-y-2">
              <Label htmlFor="department">Department *</Label>
              {isSuperAdmin ? (
                <Select 
                  value={selectedDepartment} 
                  onValueChange={handleDepartmentChange}
                >
                  <SelectTrigger className={validationErrors.department ? "border-red-500" : ""}>
                    <SelectValue placeholder="Select department" />
                  </SelectTrigger>
                  <SelectContent>
                    {departmentsData?.data?.departments?.map((dept: any) => (
                      <SelectItem key={dept.id} value={dept.name}>
                        {dept.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  value={selectedDepartment || formData.department || decodeHtmlEntities(user?.department || '')}
                  readOnly
                  className={`bg-muted/40 cursor-not-allowed ${validationErrors.department ? "border-red-500" : ""}`}
                  placeholder="Department"
                />
              )}
              {validationErrors.department && (
                <p className="text-sm text-red-500 mt-1">{validationErrors.department}</p>
              )}
            </div>

            {/* Asset Selection */}
            <div className={`space-y-2 ${isSuperAdmin ? '' : 'col-span-1'}`}>
              <Label htmlFor="asset">Asset *</Label>
              <Select 
                value={formData.assetId} 
                onValueChange={handleAssetChange}
                disabled={isSuperAdmin && !selectedDepartment}
              >
                <SelectTrigger className={validationErrors.assetId ? "border-red-500" : ""}>
                  <SelectValue placeholder={
                    isSuperAdmin && !selectedDepartment 
                      ? "Select department first" 
                      : "Select an asset"
                  } />
                </SelectTrigger>
                <SelectContent>
                  {isLoadingAssets ? (
                    <SelectItem value="loading" disabled>Loading assets...</SelectItem>
                  ) : (
                    assetsData?.data?.assets?.map((asset: any) => (
                      <SelectItem key={asset.id} value={asset.id}>
                        {asset.name} {asset.assetTag ? `(${asset.assetTag})` : ''} - {asset.location}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              {validationErrors.assetId && (
                <p className="text-sm text-red-500 mt-1">{validationErrors.assetId}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="title">Maintenance Title *</Label>
              <Select 
                value={formData.title} 
                onValueChange={(value: FormData["title"]) => setFormData(prev => ({ ...prev, title: value }))}
              >
                <SelectTrigger className={validationErrors.title ? "border-red-500" : ""}>
                  <SelectValue placeholder="Select maintenance title" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="preventive">Preventive Maintenance</SelectItem>
                  <SelectItem value="normal">Normal Maintenance</SelectItem>
                  <SelectItem value="routine">Routine Maintenance</SelectItem>
                </SelectContent>
              </Select>
              {validationErrors.title && (
                <p className="text-sm text-red-500 mt-1">{validationErrors.title}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="frequency">Frequency *</Label>
              <Select value={formData.frequency} onValueChange={(value: FormData["frequency"]) => setFormData(prev => ({ ...prev, frequency: value }))}>
                <SelectTrigger className={validationErrors.frequency ? "border-red-500" : ""}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="quarterly">Quarterly</SelectItem>
                  <SelectItem value="half-yearly">Half-Yearly</SelectItem>
                  <SelectItem value="annually">Annually</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>
              {validationErrors.frequency && (
                <p className="text-sm text-red-500 mt-1">{validationErrors.frequency}</p>
              )}
            </div>

            {formData.frequency === "custom" && (
              <div className="space-y-2">
                <Label htmlFor="customDays">Custom Frequency (Days)</Label>
                <Input
                  id="customDays"
                  type="number"
                  value={formData.customFrequencyDays === 30 ? '' : formData.customFrequencyDays?.toString() || ''}
                  onChange={(e) => {
                    const value = e.target.value === '' ? 30 : parseInt(e.target.value) || 30;
                    setFormData(prev => ({ ...prev, customFrequencyDays: value }));
                  }}
                  onBlur={(e) => {
                    if (e.target.value === '') {
                      setFormData(prev => ({ ...prev, customFrequencyDays: 30 }));
                    }
                  }}
                  placeholder="30"
                  min="1"
                  required
                />
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="priority">Priority *</Label>
              <Select value={formData.priority} onValueChange={(value: FormData["priority"]) => setFormData(prev => ({ ...prev, priority: value }))}>
                <SelectTrigger className={validationErrors.priority ? "border-red-500" : ""}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                </SelectContent>
              </Select>
              {validationErrors.priority && (
                <p className="text-sm text-red-500 mt-1">{validationErrors.priority}</p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Label htmlFor="duration">Estimated Duration *</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="ghost" size="sm" className="h-4 w-4 p-0">
                      <HelpCircle className="h-4 w-4" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-80">
                    <div className="space-y-2">
                      <h4 className="font-medium">Duration Format Examples:</h4>
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        {getDurationExamples().map((example, idx) => (
                          <div key={idx} className="font-mono bg-muted px-2 py-1 rounded">
                            {example}
                          </div>
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Use formats like "2h 30m", "2:30", or "2.5" hours
                      </p>
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
              <div className="relative">
                <Clock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  id="duration"
                  type="text"
                  value={durationInput}
                  onChange={(e) => {
                    const input = e.target.value;
                    setDurationInput(input);
                    
                    // Validate and convert to decimal hours
                    const validation = validateDuration(input, 0.1, 24);
                    if (validation.isValid && validation.decimalHours !== undefined) {
                      setFormData(prev => ({ ...prev, estimatedDuration: validation.decimalHours! }));
                      // Clear validation error
                      if (validationErrors.estimatedDuration) {
                        setValidationErrors((prev: any) => ({ ...prev, estimatedDuration: '' }));
                      }
                    } else if (input.trim() !== '') {
                      // Set validation error for non-empty invalid input
                      setValidationErrors((prev: any) => ({ 
                        ...prev, 
                        estimatedDuration: validation.errorMessage || 'Invalid duration format' 
                      }));
                    } else {
                      // Clear error for empty input
                      setValidationErrors((prev: any) => ({ ...prev, estimatedDuration: '' }));
                    }
                  }}
                  placeholder="2h 30m or 2:30 or 2.5"
                  className={cn(
                    "pl-10",
                    validationErrors.estimatedDuration ? "border-red-500" : ""
                  )}
                  required
                />
              </div>
              {validationErrors.estimatedDuration && (
                <p className="text-sm text-red-500 mt-1">{validationErrors.estimatedDuration}</p>
              )}
              {durationInput && !validationErrors.estimatedDuration && formData.estimatedDuration && (
                <p className="text-xs text-muted-foreground">
                  Duration: {formatDuration(formData.estimatedDuration, 'long')}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="startDate">Start Date *</Label>
              <Input
                id="startDate"
                type="date"
                value={formData.startDate}
                onChange={(e) => setFormData(prev => ({ ...prev, startDate: e.target.value }))}
                className={validationErrors.startDate ? "border-red-500" : ""}
                required
              />
              {validationErrors.startDate && (
                <p className="text-sm text-red-500 mt-1">{validationErrors.startDate}</p>
              )}
            </div>

            {/* Location Selection */}
            <div className="space-y-2">
              <Label htmlFor="location">Location *</Label>
              <Select 
                value={formData.location} 
                onValueChange={(value) => setFormData(prev => ({ ...prev, location: value }))}
              >
                <SelectTrigger className={validationErrors.location ? "border-red-500" : ""}>
                  <SelectValue placeholder="Select location" />
                </SelectTrigger>
                <SelectContent>
                  {isLoadingLocations ? (
                    <SelectItem value="loading" disabled>Loading locations...</SelectItem>
                  ) : (
                    locationsData?.data?.locations?.map((location: any) => (
                      <SelectItem key={location.id} value={location.name}>
                        {location.name} - {location.type}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              {validationErrors.location && (
                <p className="text-sm text-red-500 mt-1">{validationErrors.location}</p>
              )}
            </div>

            {/* Assigned Inspector */}
            <div className="space-y-2">
              <Label htmlFor="inspector">Assigned Inspector *</Label>
              <div className="relative">
                <Input
                  value={formData.assignedInspector || ""}
                  placeholder={
                    isSuperAdmin && !selectedDepartment 
                      ? "Select department first" 
                      : "Search inspector"
                  }
                  disabled={isSuperAdmin && !selectedDepartment}
                  readOnly
                  className={`cursor-pointer ${validationErrors.assignedInspector ? "border-red-500" : ""}`}
                  onClick={() => !(isSuperAdmin && !selectedDepartment) && setShowInspectorDropdown(true)}
                />
                {!(isSuperAdmin && !selectedDepartment) && employeesData?.data?.employees && employeesData.data.employees.length > 0 && (
                  <Popover open={showInspectorDropdown} onOpenChange={setShowInspectorDropdown}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="absolute right-1 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0"
                        type="button"
                        onClick={() => setShowInspectorDropdown(true)}
                      >
                        <Users className="h-4 w-4" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-full p-0" align="end">
                      <Command className="w-full">
                        <CommandInput placeholder="Search inspectors..." />
                        <CommandEmpty>
                          {employeesData.data.employees.length === 0 ? "No employees found in this department" : "No employees match your search."}
                        </CommandEmpty>
                        <div className="max-h-[200px] overflow-y-auto p-1">
                          {employeesData.data.employees.map((employee: any) => (
                            <CommandItem
                              key={employee.id}
                              value={employee.name}
                              onSelect={() => {
                                setFormData(prev => ({ ...prev, assignedInspector: employee.name }))
                                setShowInspectorDropdown(false)
                              }}
                              className="py-2 cursor-pointer hover:bg-accent"
                            >
                              <Check
                                className={cn(
                                  "mr-2 h-4 w-4",
                                  formData.assignedInspector === employee.name ? "opacity-100" : "opacity-0"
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
              </div>
              {isSuperAdmin && !selectedDepartment && (
                <p className="text-xs text-muted-foreground">
                  Please select a department first to choose an inspector
                </p>
              )}
              {!(isSuperAdmin && !selectedDepartment) && employeesData?.data?.employees && employeesData.data.employees.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No employees found in this department
                </p>
              )}
              {validationErrors.assignedInspector && (
                <p className="text-sm text-red-500 mt-1">{validationErrors.assignedInspector}</p>
              )}
            </div>
          </div>
  )
}
