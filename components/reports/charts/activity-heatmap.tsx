'use client'

import * as React from 'react'
import { REPORT_RAMP } from '@/lib/reports/palette'
import { cn } from '@/lib/utils'

/**
 * Maintenance and ticket activity as a calendar density grid — one cell per day, weeks as columns.
 *
 * WHY THIS EXISTS. Every other chart in the module aggregates into 6–13 buckets, which is exactly
 * what hides the thing a maintenance planner most wants to see: the texture. A month that totals 40
 * work orders looks identical whether they arrived evenly or all landed in one week. This is the
 * only chart here that shows a day.
 *
 * Hand-built rather than a library: Recharts has no calendar heatmap, and the alternatives are all
 * heavier than ~120 lines of grid maths. `lib/reports/print-charts.ts` has a matching SVG renderer,
 * so the printed report shows the same grid.
 */

const DAY_LABELS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun']

export interface ActivityDay {
  /** `YYYY-MM-DD`, local calendar day. */
  date: string
  count: number
}

interface Cell {
  date: Date | null
  count: number
  key: string
}

/** Buckets a count into the ramp. Zero is the empty tone, never the ramp's first colour. */
function rampIndex(count: number, max: number): number {
  if (count <= 0) return -1
  if (max <= 1) return REPORT_RAMP.length - 1
  // Square-root scale: work-order counts are heavily skewed, and a linear scale renders every
  // ordinary day as the palest tone with one dark outlier.
  const t = Math.sqrt(count) / Math.sqrt(max)
  return Math.min(REPORT_RAMP.length - 1, Math.max(0, Math.round(t * (REPORT_RAMP.length - 1))))
}

function parseLocal(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return null
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

/** Monday-first weekday index, so the grid matches how a shift roster is read. */
const isoDay = (d: Date) => (d.getDay() + 6) % 7

export function ActivityHeatmap({ data, className }: { data: ActivityDay[]; className?: string }) {
  const [hovered, setHovered] = React.useState<{ cell: Cell; x: number; y: number } | null>(null)

  const { weeks, max, monthMarks, total } = React.useMemo(() => {
    const days = data
      .map((d) => ({ ...d, parsed: parseLocal(d.date) }))
      .filter((d): d is ActivityDay & { parsed: Date } => d.parsed !== null)
      .sort((a, b) => a.parsed.getTime() - b.parsed.getTime())

    if (days.length === 0) return { weeks: [] as Cell[][], max: 0, monthMarks: [] as Array<{ col: number; label: string }>, total: 0 }

    const first = days[0]!.parsed
    // Pad to the start of that week so every column is a full Mon–Sun.
    const lead = isoDay(first)
    const cells: Cell[] = Array.from({ length: lead }, (_, i) => ({ date: null, count: 0, key: `pad-${i}` }))
    for (const d of days) cells.push({ date: d.parsed, count: d.count, key: d.date })

    const weeks: Cell[][] = []
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))

    const marks: Array<{ col: number; label: string }> = []
    let lastMonth = -1
    weeks.forEach((week, col) => {
      const firstReal = week.find((c) => c.date)
      if (!firstReal?.date) return
      const m = firstReal.date.getMonth()
      if (m !== lastMonth) {
        lastMonth = m
        marks.push({ col, label: firstReal.date.toLocaleString('default', { month: 'short' }) })
      }
    })

    return {
      weeks,
      max: Math.max(...days.map((d) => d.count), 0),
      monthMarks: marks,
      total: days.reduce((s, d) => s + d.count, 0),
    }
  }, [data])

  if (weeks.length === 0) {
    return (
      <div className={cn('flex h-full w-full items-center justify-center text-sm text-muted-foreground', className)}>
        No activity recorded for this period
      </div>
    )
  }

  return (
    <div className={cn('relative flex h-full w-full flex-col justify-center gap-2 px-3', className)}>
      <div className="flex items-start gap-2">
        {/* Weekday gutter */}
        <div className="flex shrink-0 flex-col gap-[3px] pt-[15px]">
          {DAY_LABELS.map((d, i) => (
            <span key={i} className="h-[13px] text-[9px] leading-[13px] text-muted-foreground">
              {d}
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1 overflow-x-auto">
          <div className="inline-block min-w-full">
            {/* Month ruler */}
            <div className="relative mb-1 h-3">
              {monthMarks.map((m) => (
                <span
                  key={`${m.col}-${m.label}`}
                  className="absolute text-[9px] text-muted-foreground"
                  style={{ left: `${m.col * 16}px` }}
                >
                  {m.label}
                </span>
              ))}
            </div>

            <div className="flex gap-[3px]">
              {weeks.map((week, wi) => (
                <div key={wi} className="flex flex-col gap-[3px]">
                  {week.map((cell) => {
                    const idx = cell.date ? rampIndex(cell.count, max) : -2
                    return (
                      <div
                        key={cell.key}
                        role={cell.date ? 'img' : undefined}
                        aria-label={
                          cell.date
                            ? `${cell.date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}: ${cell.count} work ${cell.count === 1 ? 'item' : 'items'}`
                            : undefined
                        }
                        onMouseEnter={(e) =>
                          cell.date &&
                          setHovered({ cell, x: e.currentTarget.offsetLeft, y: e.currentTarget.offsetTop })
                        }
                        onMouseLeave={() => setHovered(null)}
                        className={cn(
                          'h-[13px] w-[13px] rounded-[3px] transition-transform duration-150',
                          cell.date && 'hover:scale-125 hover:ring-1 hover:ring-foreground/30',
                          idx === -2 && 'bg-transparent',
                          idx === -1 && 'bg-muted',
                        )}
                        style={idx >= 0 ? { background: REPORT_RAMP[idx] } : undefined}
                      />
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Scale — a heatmap without one is decoration */}
      <div className="flex items-center justify-between pl-8 text-[10px] text-muted-foreground">
        <span className="tabular-nums">
          {total.toLocaleString()} work items · busiest day {max}
        </span>
        <span className="flex items-center gap-1">
          Less
          <span className="h-[10px] w-[10px] rounded-[2px] bg-muted" />
          {REPORT_RAMP.map((c) => (
            <span key={c} className="h-[10px] w-[10px] rounded-[2px]" style={{ background: c }} />
          ))}
          More
        </span>
      </div>

      {hovered?.cell.date && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-border bg-popover px-2 py-1 text-xs shadow-md"
          style={{ left: hovered.x + 40, top: hovered.y + 18 }}
        >
          <span className="font-medium text-popover-foreground">{hovered.cell.count}</span>
          <span className="text-muted-foreground">
            {' '}
            on {hovered.cell.date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
          </span>
        </div>
      )}
    </div>
  )
}
