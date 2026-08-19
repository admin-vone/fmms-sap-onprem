import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Plus, Trash2 } from "lucide-react"
import { ChecklistPicker } from "@/components/checklists/checklist-picker"
import type { MaintenanceChecklistItem } from "@/types/maintenance"

/** Maintenance checklist editor. Extracted verbatim from maintenance-schedule-form.tsx (P8). */
interface ChecklistSectionProps {
  checklist: MaintenanceChecklistItem[]
  checklistValidationError: string
  addChecklistItem: () => void
  addChecklistItems: (texts: string[]) => void
  updateChecklistItem: (itemIndex: number, updates: Partial<MaintenanceChecklistItem>) => void
  removeChecklistItem: (itemIndex: number) => void
  /** The schedule's department — the library is per department, not per user. */
  scheduleDepartment: string
}

export function ChecklistSection({ checklist, checklistValidationError, addChecklistItem, addChecklistItems, updateChecklistItem, removeChecklistItem, scheduleDepartment }: ChecklistSectionProps) {
  return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">
                Maintenance Checklist 
                <span className="text-red-500 ml-1">*</span>
                <span className="text-sm font-normal text-muted-foreground ml-2">
                  (At least 1 checklist item required)
                </span>
              </h3>
              <div className="flex items-center gap-2">
                <ChecklistPicker
                  module="maintenance"
                  department={scheduleDepartment}
                  existing={checklist.map((item) => item.description)}
                  onAdd={addChecklistItems}
                  size="default"
                />
                <Button type="button" variant="outline" onClick={addChecklistItem}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add Checklist Item
                </Button>
              </div>
            </div>

            {/* Validation Error Display */}
            {checklistValidationError && (
              <div className="bg-red-50 border border-red-200 rounded-md p-3">
                <p className="text-sm text-red-600">{checklistValidationError}</p>
              </div>
            )}

            {/* No Checklist Message */}
            {checklist.length === 0 && (
              <div className="bg-teal-50 border border-teal-200 rounded-md p-4 text-center">
                <p className="text-sm text-teal-600 mb-2">No checklist items added yet</p>
                <p className="text-xs text-teal-500">
                  Pick saved items from your department's library, or add at least one manually to continue
                </p>
              </div>
            )}

            {checklist.map((item, itemIndex) => (
              <div key={item.id} className="flex items-center space-x-2 p-3 border rounded-md">
                <Input
                  value={item.description}
                  onChange={(e) => updateChecklistItem(itemIndex, { description: e.target.value })}
                  placeholder="Checklist item description (e.g., Check oil level, Inspect belts...)"
                  className="flex-1"
                />
                <div className="flex items-center space-x-1">
                  <input
                    type="checkbox"
                    checked={item.isRequired}
                    onChange={(e) => updateChecklistItem(itemIndex, { isRequired: e.target.checked })}
                  />
                  <Label className="text-xs">Required</Label>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => removeChecklistItem(itemIndex)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
  )
}
