'use client'

import { useEffect, useState } from 'react'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FileText, Loader2, Palette, Contrast } from 'lucide-react'
import { REPORT_SECTIONS, type ReportSectionKey } from './reports-export'
import { cn } from '@/lib/utils'

/**
 * Choose what goes in a printed report.
 *
 * Modelled on `components/calendar/calendar-report-filter-dialog.tsx`, which already answers the same
 * question (tick modules, pick a period) — but built on the DialogHeader/DialogBody/DialogFooter
 * slots and semantic colour tokens that file predates, so the footer stays pinned and the dialog is
 * not hardcoded to a light palette (DESIGN.md §2.9, §2.10).
 */

export type ReportPeriodPreset = 'realtime' | 'week' | 'month' | 'quarter' | '6months' | 'year' | 'custom'

export interface ReportBuildOptions {
  sections: ReportSectionKey[]
  period: ReportPeriodPreset
  from: string
  to: string
  theme: 'color' | 'mono'
  orientation: 'portrait' | 'landscape'
  includeCharts: boolean
  includeTables: boolean
  includeStats: boolean
}

const PERIOD_LABELS: Array<{ value: ReportPeriodPreset; label: string }> = [
  { value: 'realtime', label: 'Last 24 hours' },
  { value: 'week', label: 'Last week' },
  { value: 'month', label: 'Last month' },
  { value: 'quarter', label: 'Last quarter' },
  { value: '6months', label: 'Last 6 months' },
  { value: 'year', label: 'Last year' },
  { value: 'custom', label: 'Custom date range' },
]

const STORAGE_KEY = 'fmms.report-builder.options'

const DEFAULTS: ReportBuildOptions = {
  sections: ['overview', 'assets', 'inventory', 'parts'],
  period: 'year',
  from: '',
  to: '',
  theme: 'color',
  orientation: 'portrait',
  includeCharts: true,
  includeTables: true,
  includeStats: true,
}

/** UI preference only — never server data, so it belongs in localStorage and not in a store. */
function loadSaved(): ReportBuildOptions {
  if (typeof window === 'undefined') return DEFAULTS
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULTS
    const parsed = JSON.parse(raw)
    const sections = Array.isArray(parsed?.sections)
      ? parsed.sections.filter((s: unknown): s is ReportSectionKey =>
          REPORT_SECTIONS.some((r) => r.key === s))
      : DEFAULTS.sections
    return { ...DEFAULTS, ...parsed, sections: sections.length > 0 ? sections : DEFAULTS.sections }
  } catch {
    // A corrupted preference must not stop someone printing a report.
    return DEFAULTS
  }
}

interface ReportBuilderDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onGenerate: (options: ReportBuildOptions) => void
  isGenerating?: boolean
}

export function ReportBuilderDialog({ open, onOpenChange, onGenerate, isGenerating = false }: ReportBuilderDialogProps) {
  const [options, setOptions] = useState<ReportBuildOptions>(DEFAULTS)

  // Read on open rather than on mount: localStorage is unavailable during SSR, and reading it here
  // also picks up a choice made in another tab.
  useEffect(() => {
    if (open) setOptions(loadSaved())
  }, [open])

  const set = <K extends keyof ReportBuildOptions>(key: K, value: ReportBuildOptions[K]) =>
    setOptions((prev) => ({ ...prev, [key]: value }))

  const toggleSection = (key: ReportSectionKey) =>
    setOptions((prev) => ({
      ...prev,
      sections: prev.sections.includes(key)
        ? prev.sections.filter((s) => s !== key)
        : // Keep the canonical order so the document reads the same however they were ticked.
          REPORT_SECTIONS.filter((r) => r.key === key || prev.sections.includes(r.key)).map((r) => r.key),
    }))

  const allSelected = options.sections.length === REPORT_SECTIONS.length
  const noneSelected = options.sections.length === 0
  const customIncomplete = options.period === 'custom' && (!options.from || !options.to)
  const customInverted = options.period === 'custom' && Boolean(options.from && options.to && options.from > options.to)
  const nothingToShow = !options.includeCharts && !options.includeTables && !options.includeStats

  const blockedReason = noneSelected
    ? 'Select at least one section.'
    : customIncomplete
      ? 'Choose both a start and an end date.'
      : customInverted
        ? 'The start date must not be after the end date.'
        : nothingToShow
          ? 'Include charts, tables or summary figures — otherwise the report is empty.'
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
            Generate Report
          </DialogTitle>
          <DialogDescription>
            Choose the sections, period and appearance. The report opens in a new tab ready to print or save as PDF.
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
                onClick={() => set('sections', allSelected ? [] : REPORT_SECTIONS.map((r) => r.key))}
              >
                {allSelected ? 'Clear all' : 'Select all'}
              </Button>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {REPORT_SECTIONS.map((sectionOption) => {
                const checked = options.sections.includes(sectionOption.key)
                return (
                  <label
                    key={sectionOption.key}
                    className={cn(
                      'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
                      checked ? 'border-primary bg-primary/5' : 'border-border hover:border-muted-foreground/40',
                    )}
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleSection(sectionOption.key)}
                      className="mt-0.5"
                      aria-label={sectionOption.label}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{sectionOption.label}</span>
                      <span className="block text-xs text-muted-foreground">{sectionOption.description}</span>
                    </span>
                  </label>
                )
              })}
            </div>
          </fieldset>

          <Separator />

          <fieldset className="space-y-3">
            <legend className="text-sm font-semibold">Period</legend>
            <Select value={options.period} onValueChange={(v) => set('period', v as ReportPeriodPreset)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERIOD_LABELS.map((p) => (
                  <SelectItem key={p.value} value={p.value}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {options.period === 'custom' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="report-from" className="text-xs font-medium">
                    Start date
                  </Label>
                  <Input
                    id="report-from"
                    type="date"
                    max={options.to || undefined}
                    value={options.from}
                    onChange={(e) => set('from', e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="report-to" className="text-xs font-medium">
                    End date
                  </Label>
                  <Input
                    id="report-to"
                    type="date"
                    min={options.from || undefined}
                    value={options.to}
                    onChange={(e) => set('to', e.target.value)}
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
                swatch={['#06b6d4', '#10b981', '#8b5cf6', '#f59e0b']}
              />
              <ThemeChoice
                selected={options.theme === 'mono'}
                onSelect={() => set('theme', 'mono')}
                icon={<Contrast className="h-4 w-4" />}
                title="Black &amp; white"
                description="Hatch patterns for mono printers"
                swatch={['#374151', '#6b7280', '#9ca3af', '#d1d5db']}
                patterned
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Page orientation</Label>
                <Select value={options.orientation} onValueChange={(v) => set('orientation', v as 'portrait' | 'landscape')}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="portrait">Portrait (A4)</SelectItem>
                    <SelectItem value="landscape">Landscape (A4)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </fieldset>

          <Separator />

          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-semibold">Include</legend>
            {(
              [
                ['includeStats', 'Summary figures', 'The headline numbers for each section'],
                ['includeCharts', 'Charts', 'Graphs drawn from the same data as the screen'],
                ['includeTables', 'Data tables', 'The underlying rows behind each chart'],
              ] as const
            ).map(([key, label, hint]) => (
              <label key={key} className="flex cursor-pointer items-start gap-3 rounded-md p-1.5 hover:bg-muted/50">
                <Checkbox checked={options[key]} onCheckedChange={(v) => set(key, Boolean(v))} className="mt-0.5" aria-label={label} />
                <span>
                  <span className="block text-sm">{label}</span>
                  <span className="block text-xs text-muted-foreground">{hint}</span>
                </span>
              </label>
            ))}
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
          <Button onClick={handleGenerate} disabled={Boolean(blockedReason) || isGenerating} className="min-w-[150px]">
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
  selected, onSelect, icon, title, description, swatch, patterned = false,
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
        {swatch.map((color, i) => (
          <span
            key={color}
            className="h-4 w-8 rounded-sm border border-border/60"
            style={
              patterned
                ? {
                    // Mirrors the hatch set in lib/reports/print-charts.ts so the preview shows what
                    // actually prints, not just a grey ramp.
                    backgroundImage: `repeating-linear-gradient(${[45, 90, -45, 0][i] ?? 45}deg, ${color} 0 2px, #fff 2px 5px)`,
                  }
                : { backgroundColor: color }
            }
          />
        ))}
      </span>
    </button>
  )
}
