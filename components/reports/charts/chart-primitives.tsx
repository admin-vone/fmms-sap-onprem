'use client'

import * as React from 'react'
import { cn } from '@/lib/utils'

/**
 * The shared shell every Reports chart sits in, plus the loading and empty states.
 *
 * WHY A SHELL AT ALL. Before this, each of the six tabs hand-rolled its own Card + title +
 * fixed-height div, at three different heights (h-40, h-64, h-80) with three different header
 * layouts — so charts on adjacent tabs did not line up and the loading branch replaced the whole
 * page with a splash. One shell means one skeleton, one empty state, one header, one height scale.
 *
 * DESIGN.md §2.7: skeletons in place of content, never a spinner in the middle of a card.
 */

/**
 * Chart heights in PIXELS, applied inline — deliberately not Tailwind classes.
 *
 * They were `h-[168px]` etc. looked up from this object, and every chart computed to ZERO height:
 * Tailwind's JIT extracts class names by scanning source text for complete literals it can match,
 * and a value pulled out of a lookup at runtime is never seen as a utility to generate. The class
 * landed on the element and no rule existed for it.
 *
 * `ResponsiveContainer` measures its parent, so a zero-height parent renders a zero-height chart —
 * which is what produced a page of empty frames with the labels spilling out below them. A layout
 * constant that a chart library measures is not a styling choice; it goes in `style`.
 */
export const CHART_HEIGHTS = {
  /** A KPI gauge or single-figure chart beside a stat. */
  sm: 168,
  /** The default: readable axis labels without dominating the fold. */
  md: 260,
  /** Full-width feature charts — treemaps, the primary trend. */
  lg: 320,
  /**
   * No fixed height: the child sizes itself. For the activity heatmap, whose height is 7 rows of
   * cells and nothing else — pinning it to 320px left it floating in ~90px of dead space above and
   * below, because a flex column centres content shorter than its box.
   */
  auto: 0,
} as const

export type ChartHeight = keyof typeof CHART_HEIGHTS

interface ChartFrameProps {
  title: string
  description?: string
  /** Rendered top-right — chart-type switchers, legends, period notes. */
  actions?: React.ReactNode
  height?: ChartHeight
  loading?: boolean
  /** When true the frame shows `emptyMessage` instead of children. */
  empty?: boolean
  emptyMessage?: string
  emptyHint?: string
  icon?: React.ReactNode
  className?: string
  /** Removes the card chrome — for charts already inside a card. */
  bare?: boolean
  children: React.ReactNode
}

export function ChartFrame({
  title,
  description,
  actions,
  height = 'md',
  loading = false,
  empty = false,
  emptyMessage = 'No data recorded for this period',
  emptyHint,
  icon,
  className,
  bare = false,
  children,
}: ChartFrameProps) {
  const body = loading ? (
    <ChartSkeleton height={height} />
  ) : empty ? (
    <ChartEmpty height={height} message={emptyMessage} hint={emptyHint} />
  ) : (
    <div className="w-full" style={height === 'auto' ? undefined : { height: CHART_HEIGHTS[height] }}>{children}</div>
  )

  if (bare) return <div className={className}>{body}</div>

  return (
    <section
      className={cn(
        // `.glass-card` is the app-wide card gradient (globals.css:572) — Reports used a flat
        // `bg-card`, which made its panels the only ones on a plain surface.
        'glass-card rounded-xl border border-border',
        // The lift is the only decoration: a real offset plus blur, not a coloured halo.
        'transition-shadow duration-200 hover:shadow-[0_2px_12px_-4px_rgb(0_0_0/0.12)]',
        className,
      )}
    >
      <header className="flex items-start justify-between gap-3 px-4 pt-4 pb-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground">
            {icon}
            {title}
          </h3>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </header>
      <div className="px-2 pb-3">{body}</div>
    </section>
  )
}

/**
 * A chart-shaped skeleton — bars of varied height under a baseline.
 *
 * Deliberately not a spinner and not a plain grey block: it occupies the same footprint the chart
 * will, so nothing shifts when data arrives (DESIGN.md §3, "nothing shifts horizontally when data
 * loads" — the same applies vertically).
 */
export function ChartSkeleton({ height = 'md' }: { height?: ChartHeight }) {
  // Fixed pattern, not random: a skeleton that reshuffles every render reads as broken.
  const bars = [52, 74, 38, 88, 61, 45, 70, 34, 80, 56, 66, 42]
  return (
    <div className="flex w-full items-end gap-1.5 px-3 pb-6 pt-3" style={{ height: CHART_HEIGHTS[height] || CHART_HEIGHTS.md }} aria-hidden="true">
      {bars.map((h, i) => (
        <div
          key={i}
          className="flex-1 animate-pulse rounded-sm bg-muted"
          style={{ height: `${h}%`, animationDelay: `${i * 60}ms` }}
        />
      ))}
    </div>
  )
}

/** An empty state that says which period is empty, not just "no data". */
export function ChartEmpty({
  height = 'md',
  message,
  hint,
}: {
  height?: ChartHeight
  message: string
  hint?: string
}) {
  return (
    <div
      className="flex w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border/70 bg-muted/20 px-6 text-center"
      style={{ height: CHART_HEIGHTS[height] || CHART_HEIGHTS.md }}
    >
      <p className="text-sm text-muted-foreground">{message}</p>
      {hint && <p className="max-w-[46ch] text-xs text-muted-foreground/80">{hint}</p>}
    </div>
  )
}

/**
 * Count a number up to its value once, on arrival.
 *
 * ONE authored moment (craft-floor: "one authored moment, not scattered effects"), exponential
 * ease-out, and it starts from an already-visible default so a reduced-motion user or a failed
 * animation frame still sees the real figure immediately.
 */
export function useCountUp(value: number, durationMs = 520): number {
  const [shown, setShown] = React.useState(value)
  const previous = React.useRef(value)

  React.useEffect(() => {
    const from = previous.current
    const to = value
    previous.current = value

    if (from === to) return
    const reduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced || !Number.isFinite(to)) {
      setShown(to)
      return
    }

    let raf = 0
    const started = performance.now()
    const tick = (now: number) => {
      const t = Math.min((now - started) / durationMs, 1)
      // easeOutExpo
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t)
      setShown(from + (to - from) * eased)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, durationMs])

  return shown
}

/** True when the visitor has asked for less motion — chart animations read this too. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false)
  React.useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

/**
 * The KPI tile: one figure, its trend against the previous period, and a one-line explanation.
 *
 * Replaces three near-duplicate card shapes on the Overview tab which each showed the same metric
 * the summary grid below showed again.
 */
export function StatTile({
  label,
  value,
  unit,
  hint,
  delta,
  deltaLabel,
  icon,
  loading = false,
  emphasis = false,
  precision = 0,
  unmeasuredLabel = 'Not recorded',
}: {
  label: string
  /**
   * `null` means NOT MEASURED, which is not the same as zero.
   *
   * A tile that prints "0h" when no record carries a duration asserts a measurement nobody took —
   * the same lie the Reports uptime gauge used to tell before it started saying "Downtime not
   * recorded". Null renders `unmeasuredLabel` instead, and suppresses the unit and the delta.
   */
  value: number | null
  unit?: string
  hint?: string
  /** Percentage-point or relative change vs the comparison period; omit when unknown. */
  delta?: number | null
  deltaLabel?: string
  icon?: React.ReactNode
  loading?: boolean
  emphasis?: boolean
  precision?: number
  unmeasuredLabel?: string
}) {
  const measured = typeof value === 'number' && Number.isFinite(value)
  const shown = useCountUp(loading || !measured ? 0 : value)

  if (loading) {
    return (
      <div className="glass-card rounded-xl border border-border p-4">
        <div className="h-3 w-24 animate-pulse rounded bg-muted" />
        <div className="mt-3 h-7 w-20 animate-pulse rounded bg-muted" />
        <div className="mt-2 h-3 w-32 animate-pulse rounded bg-muted" />
      </div>
    )
  }

  const hasDelta = measured && typeof delta === 'number' && Number.isFinite(delta)
  const up = hasDelta && delta! > 0
  const flat = hasDelta && Math.abs(delta!) < 0.05

  return (
    <div
      className={cn(
        'group glass-card rounded-xl border p-4 transition-colors duration-200',
        emphasis ? 'border-primary/40' : 'border-border hover:border-muted-foreground/30',
      )}
    >
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-2 flex items-baseline gap-1.5">
        {measured ? (
          <>
            <span className="text-[1.75rem] font-semibold leading-none tracking-tight tabular-nums text-foreground">
              {shown.toLocaleString(undefined, { minimumFractionDigits: precision, maximumFractionDigits: precision })}
            </span>
            {unit && <span className="text-sm font-medium text-muted-foreground">{unit}</span>}
          </>
        ) : (
          <span className="text-lg font-medium leading-tight text-muted-foreground">{unmeasuredLabel}</span>
        )}
      </div>
      <div className="mt-2 flex items-center gap-1.5 text-xs">
        {hasDelta && (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-medium tabular-nums',
              flat
                ? 'bg-muted text-muted-foreground'
                : up
                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                  : 'bg-destructive/12 text-destructive',
            )}
          >
            {flat ? '±' : up ? '▲' : '▼'}
            {Math.abs(delta!).toLocaleString(undefined, { maximumFractionDigits: 1 })}
            {deltaLabel}
          </span>
        )}
        {hint && <span className="truncate text-muted-foreground">{hint}</span>}
      </div>
    </div>
  )
}
