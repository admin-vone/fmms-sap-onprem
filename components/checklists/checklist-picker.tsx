"use client"

import { useMemo, useState } from "react"
import { Check, ListChecks, Loader2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandInput, CommandItem } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { useChecklists } from "@/hooks/use-checklists"
import type { ChecklistModule } from "@/lib/checklists-api"

/**
 * Pick reusable checklist lines out of the department library.
 *
 * One component for both consumers (maintenance schedules and safety inspection categories). It
 * hands back plain strings — each form owns how a string becomes its own item shape, because the two
 * shapes differ (safety items carry a riskLevel, maintenance items do not).
 *
 * `department` is the SCHEDULE's department, never the logged-in user's: a super admin creating a
 * schedule for another department must see that department's library.
 */
const MODULE_LABELS: Record<ChecklistModule, string> = {
  maintenance: "maintenance",
  safety: "safety inspection",
}

/** The pool a line is NOT in — named in the empty state so the split is obvious, not surprising. */
const OTHER_MODULE: Record<ChecklistModule, ChecklistModule> = {
  maintenance: "safety",
  safety: "maintenance",
}

interface ChecklistPickerProps {
  module: ChecklistModule
  department: string
  /** Lines already present in the form, so they cannot be added twice. */
  existing: string[]
  onAdd: (texts: string[]) => void
  /** Label on the trigger button; the safety form nests this inside a category, so it wants it short. */
  label?: string
  size?: "sm" | "default"
}

export function ChecklistPicker({
  module,
  department,
  existing,
  onAdd,
  label = "Add from library",
  size = "sm",
}: ChecklistPickerProps) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<string[]>([])

  // Only fetch once the popover has been opened — a schedule form mounts this up to one instance per
  // safety category, and none of them should fire a request just by existing.
  const { data, isLoading } = useChecklists({ module, department }, open && !!department)

  const items = data?.data?.checklists ?? []
  const capped = data?.data?.capped ?? false

  // Case-insensitive, matching the server's dedupe key — otherwise "Check oil level" typed manually
  // would not mask the library's "Check Oil Level" and the user could add a near-duplicate.
  const alreadyAdded = useMemo(
    () => new Set(existing.map((text) => text.trim().toLowerCase()).filter(Boolean)),
    [existing],
  )

  const toggle = (text: string) => {
    setSelected((current) =>
      current.includes(text) ? current.filter((t) => t !== text) : [...current, text],
    )
  }

  const commit = () => {
    if (selected.length > 0) onAdd(selected)
    setSelected([])
    setOpen(false)
  }

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) setSelected([])
  }

  const disabled = !department

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size={size}
          disabled={disabled}
          title={disabled ? "Select a department first" : undefined}
        >
          <ListChecks className="mr-2 h-4 w-4" aria-hidden />
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[420px] p-0" align="end">
        <Command>
          <CommandInput placeholder="Search saved checklist items..." />

          {isLoading ? (
            <div className="flex items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              Loading library...
            </div>
          ) : items.length === 0 ? (
            <div className="p-6 text-center">
              {/* Name the MODULE, not just the department. Maintenance and safety keep separate
                  lists, so "no items for ASRS" read as a bug when ASRS had maintenance items and
                  this was the safety picker. */}
              <p className="text-sm text-muted-foreground">
                No saved {MODULE_LABELS[module]} checklist items for {department} yet.
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {MODULE_LABELS[OTHER_MODULE[module]]} items are kept in a separate list. Type items
                in the form below — they are saved here automatically when you save.
              </p>
            </div>
          ) : (
            <>
              <CommandEmpty>No checklist items match your search.</CommandEmpty>
              <div className="max-h-[260px] overflow-y-auto p-1">
                {items.map((item) => {
                  const isAdded = alreadyAdded.has(item.text.trim().toLowerCase())
                  const isSelected = selected.includes(item.text)

                  return (
                    <CommandItem
                      key={item.id}
                      value={item.text}
                      disabled={isAdded}
                      onSelect={() => !isAdded && toggle(item.text)}
                      className={cn(
                        "cursor-pointer py-2",
                        isAdded && "cursor-not-allowed opacity-50",
                      )}
                    >
                      <Check
                        className={cn("mr-2 h-4 w-4 shrink-0", isSelected ? "opacity-100" : "opacity-0")}
                        aria-hidden
                      />
                      <span className="flex-1">{item.text}</span>
                      {isAdded && (
                        <Badge variant="secondary" className="ml-2 text-xs">
                          Added
                        </Badge>
                      )}
                    </CommandItem>
                  )
                })}
              </div>
            </>
          )}

          {items.length > 0 && (
            <div className="flex items-center justify-between gap-2 border-t p-2">
              <span className="pl-1 text-xs text-muted-foreground">
                {capped
                  ? "Showing the first 500 items — use search to narrow."
                  : `${selected.length} selected`}
              </span>
              <Button type="button" size="sm" disabled={selected.length === 0} onClick={commit}>
                Add {selected.length > 0 ? selected.length : ""} selected
              </Button>
            </div>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  )
}
