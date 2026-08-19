"use client"

import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Copy } from "lucide-react"
import { DuplicationDialog } from "@/components/common/duplication-dialog"
import type { MaintenanceSchedule } from "@/types/maintenance"
import { AssignmentAccessSection } from "@/components/maintenance/schedule-form/assignment-access-section"
import { BasicInfoSection } from "@/components/maintenance/schedule-form/basic-info-section"
import { PartsSection } from "@/components/maintenance/schedule-form/parts-section"
import { ChecklistSection } from "@/components/maintenance/schedule-form/checklist-section"
import { useMaintenanceScheduleForm } from "@/hooks/use-maintenance-schedule-form"

interface MaintenanceScheduleFormProps {
  trigger: ReactNode
  schedule?: MaintenanceSchedule
}

export function MaintenanceScheduleForm({ trigger, schedule }: MaintenanceScheduleFormProps) {
  const {
    isScheduleDialogOpen, setScheduleDialogOpen,
    setPartsValidationError, setChecklistValidationError,
    validationErrors, setValidationErrors,
    handleSubmit,
    isSuperAdmin,
    selectedDepartment,
    handleDepartmentChange,
    departmentsData, isLoadingDepartments,
    formData, setFormData,
    decodeHtmlEntities,
    user,
    handleAssetChange,
    isLoadingAssets, assetsData,
    durationInput, setDurationInput,
    isLoadingLocations, locationsData,
    showInspectorDropdown, setShowInspectorDropdown,
    employeesData,
    openAssignedDepartment, setOpenAssignedDepartment,
    openAssignedUsers, setOpenAssignedUsers,
    assignedEmployeesData, isLoadingAssignedEmployees,
    handleAssignedDepartmentChange, handleAssignedUsersChange,
    selectedAssetParts,
    parts, setParts,
    addPartFromAsset, updatePart, removePart,
    checklist, checklistValidationError,
    addChecklistItem, addChecklistItems, updateChecklistItem, removeChecklistItem,
    scheduleDepartment,
    isDuplicationDialogOpen, setIsDuplicationDialogOpen,
    handleDuplicationSuccess,
  } = useMaintenanceScheduleForm({ schedule })

  return (
    <Dialog open={isScheduleDialogOpen} onOpenChange={(open) => {
      setScheduleDialogOpen(open)
      if (!open) {
        // Clear validation errors when dialog is closed
        setPartsValidationError("")
        setChecklistValidationError("")
        setValidationErrors({})
      }
    }}>
      <DialogTrigger asChild>
        {trigger}
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{schedule ? "Edit" : "Create"} Maintenance Schedule</DialogTitle>
          <DialogDescription>
            {schedule ? "Update the" : "Set up a new"} preventive maintenance schedule for an asset.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="contents">
          <DialogBody className="space-y-6">
          {/* Basic Information */}
          <BasicInfoSection
            isSuperAdmin={isSuperAdmin}
            selectedDepartment={selectedDepartment}
            handleDepartmentChange={handleDepartmentChange}
            validationErrors={validationErrors}
            setValidationErrors={setValidationErrors}
            departmentsData={departmentsData}
            formData={formData}
            setFormData={setFormData}
            decodeHtmlEntities={decodeHtmlEntities}
            user={user}
            handleAssetChange={handleAssetChange}
            isLoadingAssets={isLoadingAssets}
            assetsData={assetsData}
            durationInput={durationInput}
            setDurationInput={setDurationInput}
            isLoadingLocations={isLoadingLocations}
            locationsData={locationsData}
            showInspectorDropdown={showInspectorDropdown}
            setShowInspectorDropdown={setShowInspectorDropdown}
            employeesData={employeesData}
          />

          {/* Assignment & Access Section */}
          <AssignmentAccessSection
            formData={formData}
            setFormData={setFormData}
            openAssignedDepartment={openAssignedDepartment}
            setOpenAssignedDepartment={setOpenAssignedDepartment}
            openAssignedUsers={openAssignedUsers}
            setOpenAssignedUsers={setOpenAssignedUsers}
            departmentsData={departmentsData}
            isLoadingDepartments={isLoadingDepartments}
            assignedEmployeesData={assignedEmployeesData}
            isLoadingAssignedEmployees={isLoadingAssignedEmployees}
            handleAssignedDepartmentChange={handleAssignedDepartmentChange}
            handleAssignedUsersChange={handleAssignedUsersChange}
          />

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
              placeholder="Detailed description of maintenance tasks..."
            />
          </div>

          {/* Asset Parts + Selected Parts */}
          <PartsSection
            formData={formData}
            selectedAssetParts={selectedAssetParts}
            parts={parts}
            setParts={setParts}
            addPartFromAsset={addPartFromAsset}
            updatePart={updatePart}
            removePart={removePart}
          />

          {/* Maintenance Checklist Section */}
          <ChecklistSection
            checklist={checklist}
            checklistValidationError={checklistValidationError}
            addChecklistItem={addChecklistItem}
            addChecklistItems={addChecklistItems}
            updateChecklistItem={updateChecklistItem}
            removeChecklistItem={removeChecklistItem}
            scheduleDepartment={scheduleDepartment}
          />

          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setScheduleDialogOpen(false)}>
              Cancel
            </Button>
            {schedule && (
              <Button 
                type="button"
                variant="outline" 
                onClick={() => setIsDuplicationDialogOpen(true)}
                className="text-teal-600 border-teal-600 hover:bg-teal-50"
              >
                <Copy className="mr-2 h-4 w-4" />
                Duplicate Schedule
              </Button>
            )}
            <Button type="submit">
              {schedule ? "Update" : "Create"} Schedule
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>

      {/* Duplication Dialog */}
      {schedule && (
        <DuplicationDialog
          isOpen={isDuplicationDialogOpen}
          onClose={() => {
            setIsDuplicationDialogOpen(false);
          }}
          onSuccess={(data: any) => {
            handleDuplicationSuccess(data);
          }}
          originalItem={{
            id: schedule.id,
            name: schedule.title || 'Unknown Schedule'
          }}
          moduleType="maintenance"
          title="Duplicate Maintenance Schedule"
          description={`Create a copy of "${schedule.title}" with a new title. All schedule data including checklist and parts will be copied except unique identifiers.`}
          nameLabel="Schedule Title"
          nameField="title"
          apiEndpoint={`/api/maintenance/schedules/${schedule.id}/duplicate`}
        />
      )}
    </Dialog>
  )
}
