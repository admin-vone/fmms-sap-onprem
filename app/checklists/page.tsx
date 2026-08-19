"use client"

/**
 * Checklists — the shared library of reusable checklist lines.
 *
 * The maintenance and safety inspection schedule forms pick from this instead of retyping the same
 * lines every time, and anything typed by hand in those forms is harvested here on save. So this
 * page is mostly a viewer: the list fills itself from real use. Adding here is for seeding a
 * department up front.
 *
 * Reading is open to everyone (scoped to their own department by the API); renaming and deleting are
 * admin-only, matching `app/api/checklists/[id]/route.ts`.
 */

import { useMemo, useState } from "react"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { PageContent, PageHeader, PageLayout } from "@/components/page-layout"
import { ConfirmDialog } from "@/components/common/confirm-dialog"
import { FilterBar } from "@/components/common/filter-bar"
import { ChecklistsTable } from "@/components/checklists/checklists-table"
import { useAuthStore } from "@/stores/auth-store"
import { useDepartments } from "@/hooks/use-departments"
import {
  useChecklists,
  useAddChecklistItems,
  useDeleteChecklistItem,
  useUpdateChecklistItem,
} from "@/hooks/use-checklists"
import type { ChecklistItem, ChecklistModule } from "@/lib/checklists-api"
import { toast } from "sonner"

const MODULE_OPTIONS: { value: ChecklistModule; label: string }[] = [
  { value: "maintenance", label: "Maintenance" },
  { value: "safety", label: "Safety Inspection" },
]

export default function ChecklistsPage() {
  const { user } = useAuthStore()
  const isSuperAdmin = user?.accessLevel === "super_admin"
  const canManage = isSuperAdmin || user?.accessLevel === "department_admin"

  const [module, setModule] = useState<ChecklistModule>("maintenance")
  const [department, setDepartment] = useState(isSuperAdmin ? "" : user?.department || "")
  const [search, setSearch] = useState("")

  const { data: departmentsData } = useDepartments()
  const { data, isLoading } = useChecklists({
    module,
    ...(department ? { department } : {}),
  })

  const addItems = useAddChecklistItems()
  const updateItem = useUpdateChecklistItem()
  const deleteItem = useDeleteChecklistItem()

  const [addOpen, setAddOpen] = useState(false)
  const [newText, setNewText] = useState("")
  // The dialog owns its own module. It used to reuse the FILTER's module, so every item added while
  // the filter sat on its "Maintenance" default silently became a maintenance item — which is why
  // the safety picker stayed empty however many items you added.
  const [newModule, setNewModule] = useState<ChecklistModule | "both">("maintenance")
  const [editing, setEditing] = useState<ChecklistItem | null>(null)
  const [editText, setEditText] = useState("")
  const [editModule, setEditModule] = useState<ChecklistModule>("maintenance")
  const [deleting, setDeleting] = useState<ChecklistItem | null>(null)

  const allItems = data?.data?.checklists ?? []
  const capped = data?.data?.capped ?? false

  // Search filters the loaded list rather than refetching, so typing does not fire a request per
  // keystroke. The API accepts ?search= too, for when a department outgrows the row cap.
  const items = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return allItems
    return allItems.filter((item) => item.text.toLowerCase().includes(term))
  }, [allItems, search])

  const isFiltered = search.trim().length > 0 || (isSuperAdmin && department !== "")

  const resetFilters = () => {
    setSearch("")
    if (isSuperAdmin) setDepartment("")
  }

  const handleAdd = async () => {
    const text = newText.trim()
    // A super admin has no implicit department, so the API would 400. Say so here instead.
    const target = department || user?.department || ""
    if (!text || !target) {
      toast.error(!target ? "Select a department first" : "Enter a checklist item")
      return
    }
    // "Both" writes one row per module — an item belongs to a single pool, so covering both means
    // two rows. Adding is idempotent, so a line that already exists in one pool is left alone.
    const targets: ChecklistModule[] =
      newModule === "both" ? ["maintenance", "safety"] : [newModule]
    try {
      let added = 0
      for (const m of targets) {
        const result = await addItems.mutateAsync({ module: m, department: target, items: [text] })
        added += result.data?.added ?? 0
      }
      toast.success(
        added > 0
          ? `Added to ${targets.map((m) => MODULE_OPTIONS.find((o) => o.value === m)?.label).join(" and ")}`
          : "That checklist item was already in the library",
      )
      setNewText("")
      setAddOpen(false)
    } catch (error: any) {
      toast.error(error?.message || "Could not add the checklist item")
    }
  }

  const handleRename = async () => {
    if (!editing) return
    const text = editText.trim()
    if (!text) {
      toast.error("Checklist text cannot be empty")
      return
    }
    try {
      await updateItem.mutateAsync({ id: editing.id, updates: { text, module: editModule } })
      toast.success(
        editModule === editing.module
          ? "Checklist item updated"
          : `Moved to ${MODULE_OPTIONS.find((o) => o.value === editModule)?.label}`,
      )
      setEditing(null)
    } catch (error: any) {
      toast.error(error?.message || "Could not update the checklist item")
    }
  }

  const handleDelete = async () => {
    if (!deleting) return
    try {
      await deleteItem.mutateAsync(deleting.id)
      toast.success("Checklist item removed from the library")
      setDeleting(null)
    } catch (error: any) {
      toast.error(error?.message || "Could not delete the checklist item")
    }
  }

  return (
    <PageLayout>
      <PageHeader>
        <div className="flex mt-4 justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Checklists</h1>
            <p className="text-muted-foreground">
              Reusable checklist items for your department, shared by maintenance and safety
              inspection schedules.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              type="button"
              onClick={() => {
                setNewModule(module)
                setAddOpen(true)
              }}
            >
              <Plus className="mr-2 h-4 w-4" aria-hidden />
              Add Item
            </Button>
          </div>
        </div>
      </PageHeader>

      <PageContent>
        <div className="space-y-4">
          <FilterBar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search checklist items..."
            activeCount={[search !== "", module !== "maintenance", isSuperAdmin && department !== ""].filter(Boolean).length}
            onClear={resetFilters}
            columns="md:grid-cols-2"
          >
            <div className="space-y-2">
              <Label htmlFor="module-filter" className="text-sm font-medium">Module</Label>
              <Select value={module} onValueChange={(value) => setModule(value as ChecklistModule)}>
                <SelectTrigger id="module-filter"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MODULE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {isSuperAdmin && (
              <div className="space-y-2">
                <Label htmlFor="department-filter" className="text-sm font-medium">Department</Label>
                <Select
                  value={department || "all"}
                  onValueChange={(value) => setDepartment(value === "all" ? "" : value)}
                >
                  <SelectTrigger id="department-filter"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All departments</SelectItem>
                    {departmentsData?.data?.departments?.map((dept) => (
                      <SelectItem key={dept.id} value={dept.name}>{dept.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </FilterBar>

          {capped && (
            <p className="text-xs text-muted-foreground">
              Showing the first 500 items for this department and module. Narrow by module or
              department to see the rest.
            </p>
          )}

          <Card className="glass-card">
            <CardContent className="p-0">
              <ChecklistsTable
                items={items}
                isLoading={isLoading}
                isFiltered={isFiltered}
                canManage={canManage}
                onEdit={(item) => {
                  setEditing(item)
                  setEditText(item.text)
                  setEditModule(item.module)
                }}
                onDelete={setDeleting}
              />
            </CardContent>
          </Card>
        </div>
      </PageContent>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Add checklist item</DialogTitle>
            <DialogDescription>
              Adds one reusable line to the {department || user?.department || "your department"}{" "}
              library.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-checklist-module">Used in</Label>
              <Select
                value={newModule}
                onValueChange={(value) => setNewModule(value as ChecklistModule | "both")}
              >
                <SelectTrigger id="new-checklist-module">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MODULE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                  <SelectItem value="both">Both</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Maintenance and safety inspection keep separate lists. Pick "Both" to add this line
                to each of them.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-checklist-text">Checklist item</Label>
              <Input
                id="new-checklist-text"
                value={newText}
                onChange={(event) => setNewText(event.target.value)}
                placeholder="e.g. Check oil level"
                maxLength={200}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleAdd} disabled={addItems.isPending}>
              {addItems.isPending ? "Adding..." : "Add Item"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Update checklist item</DialogTitle>
            <DialogDescription>
              Renaming this changes the library only. Schedules that already use it keep the wording
              they were saved with.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-checklist-module">Used in</Label>
              <Select
                value={editModule}
                onValueChange={(value) => setEditModule(value as ChecklistModule)}
              >
                <SelectTrigger id="edit-checklist-module">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MODULE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Changing this moves the line to the other module's list.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-checklist-text">Checklist item</Label>
              <Input
                id="edit-checklist-text"
                value={editText}
                onChange={(event) => setEditText(event.target.value)}
                maxLength={200}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleRename} disabled={updateItem.isPending}>
              {updateItem.isPending ? "Updating..." : "Update Item"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Remove this checklist item?"
        description={
          <>
            "{deleting?.text}" will no longer be offered when creating schedules. Schedules that
            already use it are unaffected.
          </>
        }
        isPending={deleteItem.isPending}
        onConfirm={handleDelete}
      />
    </PageLayout>
  )
}
