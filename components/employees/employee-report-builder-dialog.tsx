"use client"

import { useEffect, useState } from "react"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Contrast, FileText, Loader2, Palette } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * The employee reports' builder.
 *
 * Deliberately the same shape as `components/reports/report-builder-dialog.tsx` — sections, period,
 * appearance, includes — so someone who has printed one report knows how to print the other. It is a
 * separate component rather than a shared one because the SECTION LIST differs: this one offers an
 * individual's profile, work history and asset workload, which the Reports builder has no notion of.
 *
 * It replaces a hand-rolled `fixed inset-0` overlay hardcoded to `bg-white`, `text-slate-800` and a
 * teal gradient header — a dialog that predated both the DialogHeader/Body/Footer slots and the
 * semantic colour tokens, so it ignored the theme entirely (DESIGN.md §2.9, §2.10).
 */

export type EmployeeReportSectionKey =
  | 'profile'
  | 'metrics'
  | 'breakdown'
  | 'charts'
  | 'workHistory'
  | 'assets'

export const EMPLOYEE_REPORT_SECTIONS: Array<{
  key: EmployeeReportSectionKey
  label: string
  description: string
}> = [
  { key: 'profile', label: 'Profile', description: 'Contact details, role, shift' },
  { key: 'metrics', label: 'Performance metrics', description: 'Activity, completion rate, duration' },
  { key: 'breakdown', label: 'Work breakdown', description: 'Counts per work stream' },
  { key: 'charts', label: 'Charts', description: 'Activity, completion, mix, coverage' },
  { key: 'workHistory', label: 'Work history', description: 'The most recent items in the period' },
  { key: 'assets', label: 'Asset workload', description: 'Assets ranked by work items' },
]

export type EmployeeReportPeriod = 'month' | 'quarter' | '6months' | 'year' | 'custom'

export interface EmployeeReportOptions {
  sections: EmployeeReportSectionKey[]
  period: EmployeeReportPeriod
  from: string
  to: string
  theme: 'color' | 'mono'
  orientation: 'portrait' | 'landscape'
}

const PERIOD_LABELS: Array<{ value: EmployeeReportPeriod; label: string }> = [
  { value: 'month', label: 'Last 30 days' },
  { value: 'quarter', label: 'Last quarter' },
  { value: '6months', label: 'Last 6 months' },
  { value: 'year', label: 'Last 12 months' },
  { value: 'custom', label: 'Custom date range' },
]

const STORAGE_KEY = 'fmms.employee-report.options'

const DEFAULTS: EmployeeReportOptions = {
  sections: EMPLOYEE_REPORT_SECTIONS.map((section) => section.key),
  period: 'year',
  from: '',
  to: '',
  theme: 'color',
  orientation: 'portrait',
}

/** UI preference only — never server data, so localStorage rather than a store. */
function loadSaved(): EmployeeReportOptions {
  if (typeof window === 'undefined') return DEFAULTS
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULTS
    const parsed = JSON.parse(raw)
    const sections = Array.isArray(parsed?.sections)
      ? parsed.sections.filter((key: unknown): key is EmployeeReportSectionKey =>
          EMPLOYEE_REPORT_SECTIONS.some((section) => section.key === key))
      : DEFAULTS.sections
    return { ...DEFAULTS, ...parsed, sections: sections.length > 0 ? sections : DEFAULTS.sections }
  } catch {
    // A corrupted preference must not stop someone printing a report.
    return DEFAULTS
  }
}

interface EmployeeReportBuilderDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onGenerate: (options: EmployeeReportOptions) => void
  /** Shown under the title — the employee this report is about. */
  subject: string
  isGenerating?: boolean
  /** Set while the period's data is still being fetched, so Generate cannot run on a stale set. */
  isLoadingData?: boolean
  /** Called whenever the chosen period changes, so the caller can pre-fetch that window. */
  onPeriodChange?: (options: Pick<EmployeeReportOptions, 'period' | 'from' | 'to'>) => void
}

export function EmployeeReportBuilderDialog({
  open,
  onOpenChange,
  onGenerate,
  subject,
  isGenerating = false,
  isLoadingData = false,
  onPeriodChange,
}: EmployeeReportBuilderDialogProps) {
  const [options, setOptions] = useState<EmployeeReportOptions>(DEFAULTS)

  // Read on open rather than on mount: localStorage is unavailable during SSR, and this also picks
  // up a choice made in another tab.
  useEffect(() => {
    if (open) setOptions(loadSaved())
  }, [open])

  const set = <K extends keyof EmployeeReportOptions>(key: K, value: EmployeeReportOptions[K]) =>
    setOptions((prev) => {
      const next = { ...prev, [key]: value }
      if (key === 'period' || key === 'from' || key === 'to') {
        onPeriodChange?.({ period: next.period, from: next.from, to: next.to })
      }
      return next
    })

  const toggleSection = (key: EmployeeReportSectionKey) =>
    setOptions((prev) => ({
      ...prev,
      sections: prev.sections.includes(key)
        ? prev.sections.filter((section) => section !== key)
        : // Keep the canonical order so the document reads the same however they were ticked.
          EMPLOYEE_REPORT_SECTIONS.filter(
            (section) => section.key === key || prev.sections.includes(section.key),
          ).map((section) => section.key),
    }))

  const allSelected = options.sections.length === EMPLOYEE_REPORT_SECTIONS.length
  const noneSelected = options.sections.length === 0
  const customIncomplete = options.period === 'custom' && (!options.from || !options.to)
  const customInverted =
    options.period === 'custom' && Boolean(options.from && options.to && options.from > options.to)

  const blockedReason = noneSelected
    ? 'Select at least one section.'
    : customIncomplete
      ? 'Choose both a start and an end date.'
      : customInverted
        ? 'The start date must not be after the end date.'
        : isLoadingData
          ? 'Loading data for the selected period…'
          : ''

  const handleGenerate = () => {
    if (blockedReason) return
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(options))
    } catch {
      // Private browsing or a full quota: remembering the choice is a convenience, not a requirement.
    }
    onGenerate(options)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            Performance Report
          </DialogTitle>
          <DialogDescription>
            {subject} — choose the sections, period and appearance. The report opens in a new tab ready
            to print or save as PDF.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-6 py-1">
          <fieldset className="space-y-3">
            <div className="flex items-center justify-between">
              <legend className="text-sm font-semibold">Sections</legend>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() =>
                  set('sections', allSelected ? [] : EMPLOYEE_REPORT_SECTIONS.map((section) => section.key))
                }
              >
                {allSelected ? 'Clear all' : 'Select all'}
              </Button>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {EMPLOYEE_REPORT_SECTIONS.map((section) => {
                const checked = options.sections.includes(section.key)
                return (
                  <label
                    key={section.key}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
                      checked ? 'border-primary bg-primary/5' : 'border-border hover:border-muted-foreground/40',
                    )}
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleSection(section.key)}
                      className="mt-0.5"
                      aria-label={section.label}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{section.label}</span>
                      <span className="block text-xs text-muted-foreground">{section.description}</span>
                    </span>
                  </label>
                )
              })}
            </div>
          </fieldset>

          <Separator />

          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold">Period</legend>
            <Select value={options.period} onValueChange={(value) => set('period', value as EmployeeReportPeriod)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERIOD_LABELS.map((period) => (
                  <SelectItem key={period.value} value={period.value}>
                    {period.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {options.period === 'custom' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="employee-report-from" className="text-xs font-medium">
                    Start date
                  </Label>
                  <Input
                    id="employee-report-from"
                    type="date"
                    max={options.to || undefined}
                    value={options.from}
                    onChange={(event) => set('from', event.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="employee-report-to" className="text-xs font-medium">
                    End date
                  </Label>
                  <Input
                    id="employee-report-to"
                    type="date"
                    min={options.from || undefined}
                    value={options.to}
                    onChange={(event) => set('to', event.target.value)}
                  />
                </div>
              </div>
            )}
          </fieldset>

          <Separator />

          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold">Appearance</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <ThemeChoice
                selected={options.theme === 'color'}
                onSelect={() => set('theme', 'color')}
                icon={<Palette className="h-4 w-4" />}
                title="Colour"
                description="Matches the on-screen charts"
                swatch={['#0891b2', '#f59e0b', '#8b5cf6', '#10b981']}
              />
              <ThemeChoice
                selected={options.theme === 'mono'}
                onSelect={() => set('theme', 'mono')}
                icon={<Contrast className="h-4 w-4" />}
                title="Black &amp; white"
                description="Hatch patterns for mono printers"
                swatch={['#3a3a3a', '#6b6b6b', '#9a9a9a', '#c8c8c8']}
                patterned
              />
            </div>

            <div className="space-y-1.5 sm:max-w-[50%]">
              <Label className="text-xs font-medium">Page orientation</Label>
              <Select
                value={options.orientation}
                onValueChange={(value) => set('orientation', value as 'portrait' | 'landscape')}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="portrait">Portrait (A4)</SelectItem>
                  <SelectItem value="landscape">Landscape (A4)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </fieldset>
        </DialogBody>

        <DialogFooter>
          {/* The reason sits beside the button so a disabled control is never unexplained. */}
          {blockedReason && (
            <p className="mr-auto self-center text-xs text-destructive sm:text-left" role="alert">
              {blockedReason}
            </p>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isGenerating}>
            Cancel
          </Button>
          <Button
            onClick={handleGenerate}
            disabled={Boolean(blockedReason) || isGenerating}
            className="min-w-[150px]"
          >
            {isGenerating ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Generating…
              </>
            ) : (
              <>
                <FileText className="mr-2 h-4 w-4" />
                Generate Report
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ThemeChoice({
  selected,
  onSelect,
  icon,
  title,
  description,
  swatch,
  patterned = false,
}: {
  selected: boolean
  onSelect: () => void
  icon: React.ReactNode
  title: string
  description: string
  swatch: string[]
  patterned?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        'flex flex-col gap-2 rounded-lg border p-3 text-left transition-colors',
        selected ? 'border-primary bg-primary/5' : 'border-border hover:border-muted-foreground/40',
      )}
    >
      <span className="flex items-center gap-2 text-sm font-medium">
        {icon}
        {title}
      </span>
      <span className="text-xs text-muted-foreground">{description}</span>
      <span className="flex gap-1" aria-hidden="true">
        {swatch.map((color, index) => (
          <span
            key={color}
            className="h-4 w-8 rounded-sm border border-border/60"
            style={
              patterned
                ? {
                    // Mirrors the hatch set in lib/reports/print-charts.ts so the preview shows what
                    // actually prints, not just a grey ramp.
                    backgroundImage: `repeating-linear-gradient(${[45, 90, -45, 0][index] ?? 45}deg, ${color} 0 2px, #fff 2px 5px)`,
                  }
                : { backgroundColor: color }
            }
          />
        ))}
      </span>
    </button>
  )
}
