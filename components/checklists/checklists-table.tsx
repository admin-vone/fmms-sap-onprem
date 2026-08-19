"use client"

import { ListChecks, Pencil, Trash2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TableEmptyRow, TableSkeletonRows } from "@/components/common/table-states"
import type { ChecklistItem } from "@/lib/checklists-api"

const COLUMN_COUNT = 5

interface ChecklistsTableProps {
  items: ChecklistItem[]
  isLoading: boolean
  isFiltered: boolean
  /** Edit and delete are admin-only, matching the API. Non-admins get a read-only list. */
  canManage: boolean
  onEdit: (item: ChecklistItem) => void
  onDelete: (item: ChecklistItem) => void
}

const MODULE_LABELS: Record<ChecklistItem["module"], string> = {
  maintenance: "Maintenance",
  safety: "Safety Inspection",
}

export function ChecklistsTable({
  items,
  isLoading,
  isFiltered,
  canManage,
  onEdit,
  onDelete,
}: ChecklistsTableProps) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Checklist item</TableHead>
            <TableHead>Used in</TableHead>
            <TableHead>Department</TableHead>
            <TableHead>Added by</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableSkeletonRows rows={8} colSpan={COLUMN_COUNT} />
          ) : items.length === 0 ? (
            <TableEmptyRow
              colSpan={COLUMN_COUNT}
              icon={<ListChecks className="h-8 w-8 text-muted-foreground/40" aria-hidden />}
              message={
                isFiltered
                  ? "No checklist items match these filters."
                  : "No saved checklist items yet. They are added automatically when you save a maintenance or safety inspection schedule."
              }
            />
          ) : (
            items.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="font-medium">{item.text}</TableCell>
                <TableCell>
                  <Badge variant="outline" className="font-normal">
                    {MODULE_LABELS[item.module] ?? item.module}
                  </Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">{item.department}</TableCell>
                <TableCell className="text-muted-foreground">
                  {item.createdBy || <span className="text-muted-foreground/60">—</span>}
                </TableCell>
                <TableCell className="text-right">
                  {canManage ? (
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onEdit(item)}
                        aria-label={`Edit checklist item ${item.text}`}
                      >
                        <Pencil className="h-4 w-4" aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onDelete(item)}
                        aria-label={`Delete checklist item ${item.text}`}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" aria-hidden />
                      </Button>
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground">Admins only</span>
                  )}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  )
}
