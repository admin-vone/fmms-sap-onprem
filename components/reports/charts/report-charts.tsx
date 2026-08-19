'use client'

import * as React from 'react'
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  Treemap,
  XAxis,
  YAxis,
  Pie,
  PieChart,
} from 'recharts'
import { REPORT_SEMANTIC, seriesColor } from '@/lib/reports/palette'
import { usePrefersReducedMotion } from './chart-primitives'

/**
 * The Reports module's chart vocabulary.
 *
 * These replace the generic bar/line/pie that every tab used to draw. Each type is chosen because it
 * answers a question the generic one answers badly:
 *   • a GAUGE reads a single bounded percentage at a glance, where a one-bar bar-chart does not;
 *   • a THRESHOLD BAR reads a bounded percentage against its TARGET, which an arc cannot show — and
 *     it keeps the Overview's two percentages from being the same mark twice in a row;
 *   • a PROPORTION BAR shows a composition that is often one or two categories, where a donut turns
 *     a single category into a featureless complete ring;
 *   • a RADAR shows a four-axis metric profile as a shape you can compare between periods, where
 *     four separate bars force the reader to do that comparison themselves;
 *   • a TREEMAP encodes share AND magnitude in one mark, so a category with many cheap parts and one
 *     with few expensive ones are distinguishable — a pie collapses that to one number;
 *   • a COMPOSED chart puts a count and a running total on one time axis without implying they share
 *     a scale.
 *
 * Every one has a matching renderer in `lib/reports/print-charts.ts`, because the printed report is
 * supposed to be the same report.
 */

const AXIS = { fontSize: 11, fill: 'hsl(var(--muted-foreground))' }
const GRID_STROKE = 'hsl(var(--border))'

/** One tooltip for the whole module — Recharts' default is unstyled and ignores the theme. */
function ReportTooltip({ active, payload, label, valuePrefix = '', valueSuffix = '', nameKey }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-border bg-popover px-3 py-2 shadow-md">
      {label !== undefined && label !== '' && (
        <p className="mb-1 text-xs font-medium text-popover-foreground">{label}</p>
      )}
      {payload.map((entry: any, i: number) => (
        <p key={i} className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ background: entry.color || entry.fill }} />
          <span>{nameKey ? entry.payload?.[nameKey] : entry.name}</span>
          <span className="ml-auto font-medium tabular-nums text-popover-foreground">
            {valuePrefix}
            {typeof entry.value === 'number' ? entry.value.toLocaleString() : entry.value}
            {valueSuffix}
          </span>
        </p>
      ))}
    </div>
  )
}

/* ─────────────────────────── gauge ─────────────────────────── */

/**
 * A bounded percentage as an arc, with the figure in the middle.
 *
 * The arc is 220° rather than a full ring: a full ring at 95% and at 100% look identical, and
 * availability lives in exactly that range.
 */
export function KpiGauge({
  value,
  max = 100,
  label,
  suffix = '%',
  tone,
}: {
  value: number
  max?: number
  label?: string
  suffix?: string
  tone?: 'good' | 'warn' | 'bad' | 'accent'
}) {
  const reduced = usePrefersReducedMotion()
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0
  const color =
    tone ? REPORT_SEMANTIC[tone] : pct >= 90 ? REPORT_SEMANTIC.good : pct >= 70 ? REPORT_SEMANTIC.warn : REPORT_SEMANTIC.bad

  return (
    <div className="relative h-full w-full">
      <ResponsiveContainer width="100%" height="100%">
        <RadialBarChart
          data={[{ name: label ?? 'value', value: pct, fill: color }]}
          startAngle={200}
          endAngle={-20}
          innerRadius="66%"
          outerRadius="100%"
          barSize={16}
        >
          <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
          <RadialBar
            background={{ fill: 'hsl(var(--muted))' }}
            dataKey="value"
            cornerRadius={8}
            isAnimationActive={!reduced}
            animationDuration={640}
            animationEasing="ease-out"
          />
        </RadialBarChart>
      </ResponsiveContainer>
      {/*
        The figure alone, centred in the arc's opening. A sub-label under it landed ON the arc's
        lower ends — and the frame's own description already carries that sentence.
      */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center pt-4">
        <span className="text-[1.75rem] font-semibold tabular-nums leading-none" style={{ color }}>
          {value.toLocaleString(undefined, { maximumFractionDigits: 1 })}
          <span className="text-base font-medium">{suffix}</span>
        </span>
      </div>
    </div>
  )
}

/* ─────────────────────────── threshold bar ─────────────────────────── */

/**
 * A bounded measure read against a TARGET, not against zero — a bullet graph.
 *
 * Why not a second gauge. Availability and completion are both 0–100 percentages, so both were drawn
 * as the same 220° arc in the same semantic green, side by side. Two adjacent cards carrying the
 * identical mark for two different questions is a scanability cost paid on every visit
 * (`DESIGN.md` §1) — a reader has to consult the title to know which is which.
 *
 * A bullet graph answers the question availability actually poses: not "how far along" but "are we
 * at target". The qualitative bands supply the reference an arc has to leave to the caption, and the
 * target rule makes 97% and 100% distinguishable without zooming the scale — the flat-block problem
 * `BandArea` solves with a floored axis and a gauge cannot solve at all.
 *
 * Deliberately plain SVG-free markup: this mark is two nested boxes and a rule. Routing it through
 * Recharts would add a second `ResponsiveContainer` for a shape with no axis to measure.
 */
export function ThresholdBar({
  value,
  target = 95,
  max = 100,
  suffix = '%',
  bands = [85, 95],
  targetLabel = 'target',
}: {
  value: number
  target?: number
  max?: number
  suffix?: string
  /** Upper edge of the "bad" band and of the "warn" band, ascending. */
  bands?: [number, number]
  targetLabel?: string
}) {
  const clamped = Math.max(0, Math.min(max, value))
  const pct = max > 0 ? (clamped / max) * 100 : 0
  const [badTop, warnTop] = bands
  const color =
    clamped >= warnTop ? REPORT_SEMANTIC.good : clamped >= badTop ? REPORT_SEMANTIC.warn : REPORT_SEMANTIC.bad
  const targetPct = max > 0 ? Math.max(0, Math.min(100, (target / max) * 100)) : 0

  return (
    <div className="flex h-full w-full flex-col justify-center gap-4 px-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[1.75rem] font-semibold tabular-nums leading-none" style={{ color }}>
          {value.toLocaleString(undefined, { maximumFractionDigits: 1 })}
          <span className="text-base font-medium">{suffix}</span>
        </span>
        <span className="text-xs tabular-nums text-muted-foreground">
          {targetLabel} {target}
          {suffix}
        </span>
      </div>

      <div className="relative">
        {/* Qualitative bands: the reference range, not decoration. Darkest = worst, so the ramp
            survives a greyscale printer the same way `REPORT_RAMP` does. */}
        <div className="flex h-5 w-full overflow-hidden rounded-md" aria-hidden="true">
          <div className="bg-muted-foreground/25" style={{ width: `${(badTop / max) * 100}%` }} />
          <div className="bg-muted-foreground/15" style={{ width: `${((warnTop - badTop) / max) * 100}%` }} />
          <div className="bg-muted-foreground/[0.07]" style={{ width: `${((max - warnTop) / max) * 100}%` }} />
        </div>

        {/* The measure sits INSIDE the bands at half their height — the bullet-graph convention that
            keeps the reference visible on both sides of the bar.

            `inset-0`, not `inset-y-0 left-0`: an absolutely-positioned box with no right edge is
            shrink-to-fit, so the bar's own `width: n%` resolved against a zero-width parent and the
            measure rendered invisible while the bands underneath looked like a working chart. */}
        <div className="pointer-events-none absolute inset-0 flex items-center">
          {/* No entrance transition. Animating `width` on arrival re-runs layout every frame, and
              the authored moment on this row already belongs to the figure above it. */}
          <div className="h-2.5 rounded-r-sm rounded-l-md" style={{ width: `${pct}%`, background: color }} />
        </div>

        <div
          className="pointer-events-none absolute -top-1 bottom-[-0.25rem] w-0.5 rounded-full bg-foreground/70"
          style={{ left: `calc(${targetPct}% - 1px)` }}
          aria-hidden="true"
        />
      </div>

      <div className="flex justify-between text-[0.6875rem] tabular-nums text-muted-foreground">
        <span>0{suffix}</span>
        <span>
          {max}
          {suffix}
        </span>
      </div>
    </div>
  )
}

/* ─────────────────────────── proportion bar ─────────────────────────── */

/**
 * A composition as one 100%-wide bar, mirroring `renderProportionBar` in print.
 *
 * Why not the donut. This module's maintenance mix is derived as "has a schedule → Preventive, else
 * Corrective" (`lib/domain/reports/charts.ts`), so in real data it routinely resolves to a SINGLE
 * category — every record raised from a schedule. A donut with one slice is a complete ring: it
 * spends the whole card saying "100% of one thing", and the reader has to check the legend to learn
 * which. It also pushed the legend into its own column, which is the empty right-hand third of the
 * card this replaced.
 *
 * A proportion bar degrades honestly: one category fills the bar and says so inside it, two show
 * their split at a glance without arc-length estimation, and more than two still read left to right.
 */
export function ProportionBar({
  data,
  totalLabel,
}: {
  data: Array<{ name: string; value: number; fill?: string }>
  totalLabel: string
}) {
  const total = data.reduce((s, d) => s + (Number(d.value) || 0), 0)
  if (total <= 0) return null

  const segments = data.map((d, i) => {
    const value = Number(d.value) || 0
    return { ...d, value, share: (value / total) * 100, color: d.fill || seriesColor(i) }
  })

  return (
    <div className="flex h-full w-full flex-col justify-center gap-4 px-3">
      <div className="flex items-baseline gap-2">
        <span className="text-[1.75rem] font-semibold tabular-nums leading-none text-foreground">
          {total.toLocaleString()}
        </span>
        <span className="text-sm text-muted-foreground">{totalLabel}</span>
      </div>

      <div className="flex h-9 w-full overflow-hidden rounded-lg" role="img" aria-label={
        segments.map((s) => `${s.name} ${Math.round(s.share)}%`).join(', ')
      }>
        {segments.map((s, i) => (
          <div
            key={s.name}
            className="flex items-center justify-center"
            // Segments are flex siblings carrying text, so `scaleX` would distort the label and a
            // width transition would reflow every neighbour on each frame. It arrives at proportion.
            style={{ width: `${s.share}%`, background: s.color, marginLeft: i === 0 ? 0 : 2 }}
            title={`${s.name}: ${s.value.toLocaleString()}`}
          >
            {/* The label only when the segment can hold it — the same width guard `TreemapCell`
                uses. A clipped half-word reads as a rendering fault. */}
            {s.share >= 18 && (
              <span className="truncate px-2 text-xs font-medium text-white">
                {Math.round(s.share)}%
              </span>
            )}
          </div>
        ))}
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {segments.map((s) => (
          <li key={s.name} className="flex min-w-0 items-center gap-1.5">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden="true" />
            <span className="truncate text-muted-foreground">{s.name}</span>
            <span className="font-medium tabular-nums text-foreground">{s.value.toLocaleString()}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ─────────────────────────── composed trend ─────────────────────────── */

/** Bars for the per-period figure, a line for its running total. Two questions, one time axis. */
export function TrendComposed({
  data,
  barKey,
  lineKey,
  barName,
  lineName,
  valuePrefix = '',
}: {
  data: Array<Record<string, unknown>>
  barKey: string
  lineKey?: string
  barName: string
  lineName?: string
  valuePrefix?: string
}) {
  const reduced = usePrefersReducedMotion()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id="trend-bar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={seriesColor(0)} stopOpacity={0.95} />
            <stop offset="100%" stopColor={seriesColor(0)} stopOpacity={0.55} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID_STROKE }} />
        <YAxis tick={AXIS} tickLine={false} axisLine={false} width={52} />
        <Tooltip content={<ReportTooltip valuePrefix={valuePrefix} />} cursor={{ fill: 'hsl(var(--muted)/0.5)' }} />
        <Bar
          dataKey={barKey}
          name={barName}
          fill="url(#trend-bar)"
          radius={[5, 5, 0, 0]}
          maxBarSize={56}
          isAnimationActive={!reduced}
          animationDuration={520}
        />
        {lineKey && (
          <Line
            type="monotone"
            dataKey={lineKey}
            name={lineName ?? lineKey}
            stroke={seriesColor(1)}
            strokeWidth={2}
            dot={false}
            isAnimationActive={!reduced}
            animationDuration={640}
          />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  )
}

/** A filled band for a bounded series (availability), with the axis zoomed to where the data lives. */
export function BandArea({
  data,
  dataKey,
  name,
  suffix = '%',
}: {
  data: Array<Record<string, unknown>>
  dataKey: string
  name: string
  suffix?: string
}) {
  const reduced = usePrefersReducedMotion()
  // Only MEASURED points set the axis floor. A null point is "not measured", and coercing it with
  // `Number(x) || 0` pulled the minimum to 0 — which floors the axis at 0 and reproduces exactly the
  // flat block this zoom exists to avoid. Recharts already renders a null as a gap in the line.
  const values = data
    .map((d) => Number(d[dataKey]))
    .filter((v): v is number => Number.isFinite(v))
  // A 0–100 axis renders 97%–100% as a flat block. Floor the axis at a round number below the
  // minimum instead, and label it, so real variation is visible without truncating misleadingly.
  const min = values.length ? Math.min(...values) : 0
  const floor = Math.max(0, Math.floor((min - 2) / 5) * 5)

  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id="band-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={seriesColor(2)} stopOpacity={0.32} />
            <stop offset="100%" stopColor={seriesColor(2)} stopOpacity={0.04} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
        <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID_STROKE }} />
        <YAxis
          domain={[floor, 100]}
          tick={AXIS}
          tickLine={false}
          axisLine={false}
          width={52}
          tickFormatter={(v) => `${v}${suffix}`}
        />
        <Tooltip content={<ReportTooltip valueSuffix={suffix} />} />
        <Area
          type="monotone"
          dataKey={dataKey}
          name={name}
          stroke={seriesColor(2)}
          strokeWidth={2}
          fill="url(#band-fill)"
          isAnimationActive={!reduced}
          animationDuration={620}
        />
      </ComposedChart>
    </ResponsiveContainer>
  )
}

/* ─────────────────────────── radar ─────────────────────────── */

/** A four-axis metric profile as one shape, comparable at a glance between periods. */
export function MetricRadar({
  data,
  nameKey = 'label',
  valueKey = 'value',
}: {
  data: Array<Record<string, unknown>>
  nameKey?: string
  valueKey?: string
}) {
  const reduced = usePrefersReducedMotion()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <RadarChart data={data} outerRadius="72%">
        <PolarGrid stroke={GRID_STROKE} />
        <PolarAngleAxis dataKey={nameKey} tick={{ ...AXIS, fontSize: 10 }} />
        <PolarRadiusAxis tick={false} axisLine={false} />
        <Tooltip content={<ReportTooltip nameKey={nameKey} />} />
        <Radar
          name="Normalised"
          dataKey={valueKey}
          stroke={seriesColor(0)}
          fill={seriesColor(0)}
          fillOpacity={0.28}
          strokeWidth={2}
          isAnimationActive={!reduced}
          animationDuration={620}
        />
      </RadarChart>
    </ResponsiveContainer>
  )
}

/* ─────────────────────────── treemap ─────────────────────────── */

function TreemapCell(props: any) {
  const { x, y, width, height, name, value, index, share } = props
  const fill = props.payload?.fill || seriesColor(index ?? 0)
  const showLabel = width > 56 && height > 34
  const showValue = width > 56 && height > 52
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} rx={4} fill={fill} stroke="hsl(var(--card))" strokeWidth={2} />
      {showLabel && (
        <text x={x + 8} y={y + 18} fontSize={11} fontWeight={600} fill="#ffffff" className="pointer-events-none">
          {String(name).length > Math.floor(width / 7) ? `${String(name).slice(0, Math.floor(width / 7) - 1)}…` : name}
        </text>
      )}
      {showValue && (
        <text x={x + 8} y={y + 34} fontSize={10} fill="#ffffff" fillOpacity={0.86} className="pointer-events-none">
          {Number(value).toLocaleString()}
          {share ? ` · ${share}%` : ''}
        </text>
      )}
    </g>
  )
}

/** Share AND magnitude in one mark — a pie shows only share. */
export function CategoryTreemap({ data }: { data: Array<{ name: string; value: number; fill?: string; share?: number }> }) {
  const reduced = usePrefersReducedMotion()
  return (
    <ResponsiveContainer width="100%" height="100%">
      <Treemap
        data={data}
        dataKey="value"
        stroke="hsl(var(--card))"
        content={<TreemapCell />}
        isAnimationActive={!reduced}
        animationDuration={520}
      >
        <Tooltip content={<ReportTooltip nameKey="name" />} />
      </Treemap>
    </ResponsiveContainer>
  )
}

/* ─────────────────────────── ranked bar ─────────────────────────── */

/**
 * Horizontal bars, ranked. Category names are words ("Consumables", "Hydraulic Pump Seal") and a
 * vertical axis rotates them to 45° where a horizontal one simply reads them.
 */
export function RankedBar({
  data,
  valueKey = 'value',
  labelKey = 'label',
  valuePrefix = '',
  valueSuffix = '',
}: {
  data: Array<Record<string, unknown>>
  valueKey?: string
  labelKey?: string
  valuePrefix?: string
  valueSuffix?: string
}) {
  const reduced = usePrefersReducedMotion()
  const longest = data.reduce((m, d) => Math.max(m, String(d[labelKey] ?? '').length), 0)
  // The AXIS owns the label gutter, not the chart margin. Reserving the space with `margin.left` and
  // setting `width={0}` on the axis renders the bars in the right place with NO category names at
  // all — Recharts draws category ticks inside the axis width, so a zero-width axis has nowhere to
  // put them.
  const gutter = Math.min(Math.max(longest * 6.6, 56), 168)
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart layout="vertical" data={data} margin={{ top: 4, right: 44, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} horizontal={false} />
        <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} />
        <YAxis
          type="category"
          dataKey={labelKey}
          tick={AXIS}
          tickLine={false}
          axisLine={false}
          width={gutter}
          interval={0}
        />
        <Tooltip content={<ReportTooltip valuePrefix={valuePrefix} valueSuffix={valueSuffix} />} cursor={{ fill: 'hsl(var(--muted)/0.5)' }} />
        <Bar dataKey={valueKey} radius={[0, 5, 5, 0]} maxBarSize={26} isAnimationActive={!reduced} animationDuration={520}>
          {data.map((row: any, i) => (
            <Cell key={i} fill={row.fill || seriesColor(i)} />
          ))}
        </Bar>
      </ComposedChart>
    </ResponsiveContainer>
  )
}

/* ─────────────────────────── donut ─────────────────────────── */

/** A donut whose hole carries the total — the number a pie makes you add up yourself. */
export function DonutBreakdown({
  data,
  totalLabel,
  unit,
}: {
  data: Array<{ name: string; value: number; fill?: string }>
  totalLabel: string
  unit?: string
}) {
  const reduced = usePrefersReducedMotion()
  const total = data.reduce((s, d) => s + (Number(d.value) || 0), 0)
  return (
    <div className="relative h-full w-full">
      {/*
        The pie gets its OWN box and the legend is a sibling, rather than Recharts' built-in legend
        shrinking the plot area from inside. That coupling is what put the centre total off-centre:
        the overlay could only guess where the ring had ended up, and every guess was a percentage
        that had to be re-tuned whenever the legend's width changed.
      */}
      <div className="flex h-full w-full items-center gap-2">
        <div className="relative h-full min-w-0 flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius="58%"
                outerRadius="84%"
                paddingAngle={2}
                stroke="hsl(var(--card))"
                strokeWidth={2}
                isAnimationActive={!reduced}
                animationDuration={560}
              >
                {data.map((d, i) => (
                  <Cell key={i} fill={d.fill || seriesColor(i)} />
                ))}
              </Pie>
              <Tooltip content={<ReportTooltip />} />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-semibold tabular-nums leading-none text-foreground">
              {total.toLocaleString()}
            </span>
            <span className="mt-1 text-xs text-muted-foreground">
              {totalLabel}
              {unit ? ` ${unit}` : ''}
            </span>
          </div>
        </div>

        <ul className="flex max-h-full shrink-0 flex-col gap-1.5 overflow-y-auto pr-1 text-xs">
          {data.map((d, i) => (
            <li key={d.name} className="flex items-center gap-1.5">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: d.fill || seriesColor(i) }}
                aria-hidden="true"
              />
              <span className="truncate text-muted-foreground">{d.name}</span>
              <span className="ml-auto pl-1 font-medium tabular-nums text-foreground">
                {Number(d.value).toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
