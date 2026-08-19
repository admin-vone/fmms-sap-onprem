/**
 * Chart rendering for PRINTED reports: data in, an SVG string out.
 *
 * No React, no DOM, no dependency — so a chart can be built for a section the user is not currently
 * looking at, which is the whole point of letting them tick six sections in a dialog. The approach
 * this replaced (`lib/chart-to-image.ts`, now deleted) scraped a MOUNTED Recharts SVG out of the
 * page and inlined every computed style on every node: it needed the chart on screen, raced a 500 ms
 * timer, and produced megabytes. In the employee performance report — its last consumer — the
 * container ids it looked up were rendered by nothing at all, so it silently returned an empty
 * string and that report printed placeholder boxes instead of charts for its entire existence.
 *
 * Output is INLINE `<svg>`, never `<img src="data:...">`: vector all the way to the printer, so a
 * chart is as sharp as the paper allows instead of being resampled from screen pixels.
 *
 * ── Constraints that are load-bearing, not style ──────────────────────────────────────────────
 * Everything here passes through `sanitizeReportHtml` (`lib/report-shell.ts`), which runs DOMPurify
 * with `FORBID_TAGS: ['style','link','base']` over the whole document. Therefore:
 *   • presentation attributes ONLY (fill, stroke, font-size, text-anchor). Never a <style> block
 *     inside the SVG, and never a style="" attribute carrying url(...) — both are removed.
 *   • every id is namespaced with the chart's own id, because several charts share one document and
 *     a duplicate <pattern id> would make one chart adopt another's fill.
 * Measured, not assumed: a probe ran this exact construct set through the real sanitizer in a
 * browser — <defs>, <pattern>, fill="url(#id)", stroke-dasharray, transform, text-anchor and
 * viewBox all survive intact.
 *
 * ── Why mono is patterns, not just greys ──────────────────────────────────────────────────────
 * A greyscale ramp alone collapses on a mono laser printer: adjacent categories land on tones a
 * reader cannot separate, and toner density varies by device. Hatch fills carry the distinction
 * structurally, which is the standard accessibility technique and also what makes the output
 * legible to a colour-blind reader.
 */

import { REPORT_SERIES } from './palette'

export type ChartTheme = 'color' | 'mono'

export interface SeriesDef {
  /** Key into each datum. */
  key: string
  /** Legend label. */
  name: string
  /** Overrides the palette slot; ignored in mono. */
  color?: string
}

export interface ChartDatum {
  label: string
  [key: string]: unknown
}

export interface ChartOptions {
  /** Unique within one document — namespaces every generated id. */
  id: string
  theme: ChartTheme
  width?: number
  height?: number
  /** Rendered above the plot, inside the SVG, so it travels with the chart. */
  caption?: string
  valuePrefix?: string
  valueSuffix?: string
  /** Print value labels on bars/points when the series is short enough to stay readable. */
  showValues?: boolean
  emptyMessage?: string
}

/* ────────────────────────────── palette ────────────────────────────── */

/** The on-screen palette itself, so a printed chart cannot drift from the chart it depicts. */
const COLOR_PALETTE = REPORT_SERIES

/**
 * Tones far enough apart to survive a mono laser printer; pattern carries the rest.
 *
 * TRUE NEUTRAL greys (r = g = b), not Tailwind's slate ramp. `#374151` and friends carry a blue cast
 * — a "black and white" report printed on a colour device would come out faintly blue, which is not
 * what the option promises. Verified by asserting every fill and stroke in a mono document is neutral.
 */
const MONO_PALETTE = ['#3a3a3a', '#6b6b6b', '#9a9a9a', '#525252', '#c8c8c8', '#1f1f1f', '#808080', '#e0e0e0']

// Chrome is neutral in BOTH themes: the difference from the slate equivalents is imperceptible on
// screen, and it means a mono document has no tinted pixel anywhere without a second palette.
const INK = '#1a1a1a'
const MUTED = '#666666'
const GRID = '#e6e6e6'
const AXIS = '#999999'

const FONT = 11
const TITLE_FONT = 12

function seriesFill(theme: ChartTheme, index: number, chartId: string, override?: string): string {
  if (theme === 'mono') return `url(#${chartId}-p${index % 6})`
  return override || COLOR_PALETTE[index % COLOR_PALETTE.length]!
}

/** Stroke must be a flat colour even in mono — a hatch pattern on a 2px line is invisible. */
function seriesStroke(theme: ChartTheme, index: number, override?: string): string {
  if (theme === 'mono') return MONO_PALETTE[index % MONO_PALETTE.length]!
  return override || COLOR_PALETTE[index % COLOR_PALETTE.length]!
}

/** Dashes give mono line charts a second distinguishing channel besides tone. */
function seriesDash(theme: ChartTheme, index: number): string {
  if (theme === 'color' || index === 0) return ''
  return [' ', '6 3', '2 3', '8 3 2 3', '4 2', '1 3'][index % 6] || ''
}

/**
 * Six hatch patterns, emitted once per chart.
 * Each is drawn on an opaque white tile so overlapping marks cannot show through on paper.
 */
function patternDefs(chartId: string): string {
  const tone = (i: number) => MONO_PALETTE[i % MONO_PALETTE.length]!
  const tile = (i: number, body: string) =>
    `<pattern id="${chartId}-p${i}" width="8" height="8" patternUnits="userSpaceOnUse">` +
    `<rect width="8" height="8" fill="#ffffff"></rect>${body}</pattern>`

  // Ordered so ADJACENT indices differ in direction, not just tone: series 0 and 1 sit side by side
  // in a grouped bar and two diagonals at 45° apart are hard to tell apart at print size, whereas
  // diagonal-vs-horizontal is unmistakable.
  return `<defs>${[
    tile(0, `<path d="M0 8 L8 0" stroke="${tone(0)}" stroke-width="2.5"></path>`),
    tile(1, `<path d="M0 2 L8 2 M0 6 L8 6" stroke="${tone(1)}" stroke-width="1.6"></path>`),
    tile(2, `<path d="M0 0 L8 8" stroke="${tone(2)}" stroke-width="2.2"></path>`),
    tile(3, `<path d="M2 0 L2 8 M6 0 L6 8" stroke="${tone(3)}" stroke-width="1.6"></path>`),
    tile(4, `<path d="M0 8 L8 0 M0 0 L8 8" stroke="${tone(5)}" stroke-width="1.2"></path>`),
    tile(5, `<circle cx="2" cy="2" r="1.6" fill="${tone(0)}"></circle><circle cx="6" cy="6" r="1.6" fill="${tone(0)}"></circle>`),
  ].join('')}</defs>`
}

/* ────────────────────────────── helpers ────────────────────────────── */

/**
 * Escape for SVG text content and attribute values.
 *
 * Axis labels are DATA — a part category, an asset name, a transaction type someone typed. Without
 * this, a category called `</text><script>` would break out of the element. The document is
 * sanitized downstream as well; this is the escape at the point of construction so the string is
 * inert before it is ever concatenated.
 */
function esc(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : 0
}

/** Round to 2dp so coordinates stay short — a full report carries thousands of them. */
const c = (n: number): string => (Math.round(n * 100) / 100).toString()

function niceCeil(value: number): number {
  if (value <= 0) return 1
  const exp = Math.floor(Math.log10(value))
  const base = Math.pow(10, exp)
  const frac = value / base
  const nice = frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 2.5 ? 2.5 : frac <= 5 ? 5 : 10
  return nice * base
}

/** An axis whose top is a round number and whose ticks divide it evenly. */
function axisScale(maxValue: number, tickCount = 4): { max: number; ticks: number[] } {
  if (!Number.isFinite(maxValue) || maxValue <= 0) {
    return { max: 1, ticks: [0, 1] }
  }
  const step = niceCeil(maxValue / tickCount)
  const max = step * tickCount
  return { max, ticks: Array.from({ length: tickCount + 1 }, (_, i) => i * step) }
}

function formatValue(value: number, opts: ChartOptions): string {
  const abs = Math.abs(value)
  const body =
    abs >= 1_000_000 ? `${Math.round(value / 100_000) / 10}M`
    : abs >= 10_000 ? `${Math.round(value / 100) / 10}k`
    : Number.isInteger(value) ? value.toLocaleString()
    : (Math.round(value * 10) / 10).toLocaleString()
  return `${opts.valuePrefix ?? ''}${body}${opts.valueSuffix ?? ''}`
}

function text(x: number, y: number, body: string, attrs: Record<string, string | number> = {}): string {
  const merged = { 'font-size': FONT, fill: MUTED, ...attrs }
  const attr = Object.entries(merged).map(([k, v]) => `${k}="${esc(v)}"`).join(' ')
  return `<text x="${c(x)}" y="${c(y)}" ${attr}>${esc(body)}</text>`
}

function frame(opts: ChartOptions, width: number, height: number, body: string): string {
  const title = opts.caption
    ? text(0, TITLE_FONT, opts.caption, { 'font-size': TITLE_FONT, fill: INK, 'font-weight': '600' })
    : ''
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
    `viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(opts.caption || 'Chart')}">` +
    (opts.theme === 'mono' ? patternDefs(opts.id) : '') +
    title +
    body +
    `</svg>`
  )
}

/** Stated absence beats an empty axis, which reads as "the chart is broken". */
export function emptyChartBody(
  opts: ChartOptions,
  width: number,
  height: number,
  message = opts.emptyMessage ?? 'No data recorded for this period',
): string {
  return (
    `<rect x="0" y="${c(TITLE_FONT + 6)}" width="${width}" height="${c(height - TITLE_FONT - 6)}" ` +
    `fill="#fbfbfb" stroke="${GRID}" stroke-width="1"></rect>` +
    text(width / 2, height / 2 + 4, message, { 'text-anchor': 'middle', fill: MUTED, 'font-style': 'italic' })
  )
}

function emptyChart(opts: ChartOptions, width: number, height: number): string {
  return frame(opts, width, height, emptyChartBody(opts, width, height))
}

/** Thin tick labels when they would collide, then rotate what is left if it is still tight. */
function labelStride(count: number, plotWidth: number): number {
  const perLabel = plotWidth / Math.max(count, 1)
  if (perLabel >= 44) return 1
  return Math.ceil(44 / perLabel)
}

function legend(series: SeriesDef[], opts: ChartOptions, x: number, y: number): string {
  if (series.length < 2) return ''
  let cursor = x
  return series
    .map((s, i) => {
      const swatch =
        `<rect x="${c(cursor)}" y="${c(y - 8)}" width="10" height="10" rx="2" ` +
        `fill="${seriesFill(opts.theme, i, opts.id, s.color)}" stroke="${seriesStroke(opts.theme, i, s.color)}" stroke-width="1"></rect>`
      const label = text(cursor + 14, y, s.name, { fill: INK })
      cursor += 14 + s.name.length * 6.2 + 16
      return swatch + label
    })
    .join('')
}

/* ────────────────────────────── charts ────────────────────────────── */

interface CartesianInput extends ChartOptions {
  data: ChartDatum[]
  series: SeriesDef[]
}

/**
 * Shared plot geometry so bar, line and area charts align pixel-for-pixel in one document.
 *
 * The top reserve accounts for the value labels as well as the caption: a series that peaks near the
 * axis maximum — availability at 98% of a 100% axis — draws its label ABOVE the plot, and without
 * this it collided with the caption. The bottom reserve grows when tick labels have to rotate,
 * because a 45° label descends further than an upright one and was being clipped off the SVG.
 */
function plotBox(
  opts: ChartOptions,
  width: number,
  height: number,
  { hasLegend, rotate, showValues }: { hasLegend: boolean; rotate: boolean; showValues: boolean },
) {
  const top = (opts.caption ? TITLE_FONT + 10 : 4) + (showValues ? 11 : 2)
  const bottom = height - (rotate ? 42 : 26) - (hasLegend ? 18 : 0)
  return { left: 46, right: width - 10, top, bottom, legendY: height - 6 }
}

/** Decided before the box is measured, because the box's height depends on the answer. */
function needsRotation(count: number, width: number): boolean {
  return count > 0 && (width - 56) / count < 30
}

function gridAndAxes(
  scale: { max: number; ticks: number[] },
  box: { left: number; right: number; top: number; bottom: number },
  opts: ChartOptions,
): string {
  const yOf = (v: number) => box.bottom - (v / scale.max) * (box.bottom - box.top)
  return (
    scale.ticks
      .map((tick) =>
        `<line x1="${c(box.left)}" y1="${c(yOf(tick))}" x2="${c(box.right)}" y2="${c(yOf(tick))}" ` +
        `stroke="${GRID}" stroke-width="1"${tick === 0 ? '' : ' stroke-dasharray="3 3"'}></line>` +
        text(box.left - 6, yOf(tick) + 3.5, formatValue(tick, opts), { 'text-anchor': 'end' }),
      )
      .join('') +
    `<line x1="${c(box.left)}" y1="${c(box.top)}" x2="${c(box.left)}" y2="${c(box.bottom)}" stroke="${AXIS}" stroke-width="1"></line>`
  )
}

function xTickLabels(
  data: ChartDatum[],
  box: { left: number; right: number; bottom: number },
  bandWidth: number,
  offset: number,
  rotate: boolean,
): string {
  const stride = labelStride(data.length, box.right - box.left)
  return data
    .map((d, i) => {
      if (i % stride !== 0) return ''
      const x = box.left + offset + i * bandWidth
      return rotate
        ? text(x, box.bottom + 14, d.label, { 'text-anchor': 'end', transform: `rotate(-45 ${c(x)} ${c(box.bottom + 14)})` })
        : text(x, box.bottom + 15, d.label, { 'text-anchor': 'middle' })
    })
    .join('')
}

export function renderBarChart(input: CartesianInput): string {
  const width = input.width ?? 680
  const height = input.height ?? 260
  const { data, series } = input
  if (!data.length || !series.length) return emptyChart(input, width, height)

  const hasLegend = series.length > 1
  const showValues = input.showValues !== false && data.length * series.length <= 14
  const rotate = needsRotation(data.length, width)
  const box = plotBox(input, width, height, { hasLegend, rotate, showValues })
  const max = Math.max(...data.flatMap((d) => series.map((s) => num(d[s.key]))), 0)
  const scale = axisScale(max)
  const yOf = (v: number) => box.bottom - (v / scale.max) * (box.bottom - box.top)

  const band = (box.right - box.left) / data.length
  const groupPad = Math.min(band * 0.22, 14)
  // Capped: with one or two categories an uncapped bar spans hundreds of pixels and reads as a block
  // of colour rather than a measurement. Real fleets have more categories; a demo fleet has one.
  const barW = Math.max(Math.min((band - groupPad * 2) / series.length, 96), 1)
  // Re-centre the group once the cap bites, so bars sit under their tick label instead of hard left.
  const groupW = barW * series.length
  const groupOffset = (band - groupW) / 2

  const bars = data
    .map((d, i) =>
      series
        .map((s, si) => {
          const value = num(d[s.key])
          const x = box.left + i * band + groupOffset + si * barW
          const y = yOf(value)
          const h = Math.max(box.bottom - y, value > 0 ? 1 : 0)
          if (h <= 0) return ''
          const rect =
            `<rect x="${c(x)}" y="${c(y)}" width="${c(Math.max(barW - 1.5, 1))}" height="${c(h)}" ` +
            `fill="${seriesFill(input.theme, si, input.id, s.color)}" ` +
            `stroke="${seriesStroke(input.theme, si, s.color)}" stroke-width="0.8"></rect>`
          const label = showValues && value > 0
            ? text(x + barW / 2, y - 4, formatValue(value, input), { 'text-anchor': 'middle', fill: INK, 'font-size': 9.5 })
            : ''
          return rect + label
        })
        .join(''),
    )
    .join('')

  return frame(
    input,
    width,
    height,
    gridAndAxes(scale, box, input) +
      bars +
      xTickLabels(data, box, band, band / 2, rotate) +
      (hasLegend ? legend(series, input, box.left, box.legendY) : ''),
  )
}

export function renderLineChart(input: CartesianInput & { area?: boolean }): string {
  const width = input.width ?? 680
  const height = input.height ?? 260
  const { data, series } = input
  if (!data.length || !series.length) return emptyChart(input, width, height)

  const hasLegend = series.length > 1
  const showValues = input.showValues !== false && data.length * series.length <= 10
  const rotate = needsRotation(data.length, width)
  const box = plotBox(input, width, height, { hasLegend, rotate, showValues })
  const max = Math.max(...data.flatMap((d) => series.map((s) => num(d[s.key]))), 0)
  const scale = axisScale(max)
  const yOf = (v: number) => box.bottom - (v / scale.max) * (box.bottom - box.top)

  // A single point has no span to spread across, so it is centred rather than pinned to the axis.
  const step = data.length > 1 ? (box.right - box.left) / (data.length - 1) : 0
  const xOf = (i: number) => (data.length > 1 ? box.left + i * step : (box.left + box.right) / 2)

  const paths = series
    .map((s, si) => {
      const points = data.map((d, i) => ({ x: xOf(i), y: yOf(num(d[s.key])), v: num(d[s.key]) }))
      const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${c(p.x)} ${c(p.y)}`).join(' ')
      const stroke = seriesStroke(input.theme, si, s.color)
      const dash = seriesDash(input.theme, si)

      const areaPath = input.area
        ? `<path d="${line} L${c(points[points.length - 1]!.x)} ${c(box.bottom)} L${c(points[0]!.x)} ${c(box.bottom)} Z" ` +
          `fill="${input.theme === 'mono' ? seriesFill(input.theme, si, input.id, s.color) : stroke}" ` +
          `${input.theme === 'mono' ? '' : 'fill-opacity="0.15" '}stroke="none"></path>`
        : ''

      const dots = points
        .map((p) =>
          p.v > 0 || data.length <= 12
            ? `<circle cx="${c(p.x)}" cy="${c(p.y)}" r="2.6" fill="#ffffff" stroke="${stroke}" stroke-width="1.6"></circle>`
            : '',
        )
        .join('')

      // Clamped inside the plot: the first and last points sit ON the axis bounds, so a centred
      // label there hangs over the y-axis ticks (or off the right edge) and is clipped.
      const labels = showValues
        ? points
            .map((p) => {
              const half = formatValue(p.v, input).length * 2.7
              const x = Math.min(Math.max(p.x, box.left + half), box.right - half)
              return text(x, p.y - 7, formatValue(p.v, input), { 'text-anchor': 'middle', fill: INK, 'font-size': 9.5 })
            })
            .join('')
        : ''

      return (
        areaPath +
        `<path d="${line}" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"` +
        (dash ? ` stroke-dasharray="${dash}"` : '') +
        `></path>` +
        dots +
        labels
      )
    })
    .join('')

  return frame(
    input,
    width,
    height,
    gridAndAxes(scale, box, input) +
      paths +
      xTickLabels(data, box, step || box.right - box.left, 0, rotate) +
      (hasLegend ? legend(series, input, box.left, box.legendY) : ''),
  )
}

export function renderAreaChart(input: CartesianInput): string {
  return renderLineChart({ ...input, area: true })
}

interface PieInput extends ChartOptions {
  data: Array<{ label: string; value: number; color?: string }>
  donut?: boolean
}

export function renderPieChart(input: PieInput): string {
  const width = input.width ?? 680
  const height = input.height ?? 260
  const slices = input.data.filter((d) => num(d.value) > 0)
  if (!slices.length) return emptyChart(input, width, height)

  const top = input.caption ? TITLE_FONT + 10 : 4
  const cy = top + (height - top) / 2
  const radius = Math.min((height - top) / 2 - 12, 96)
  const cx = radius + 22
  const total = slices.reduce((sum, d) => sum + num(d.value), 0)
  const inner = input.donut ? radius * 0.55 : 0

  let angle = -Math.PI / 2
  const arcs = slices
    .map((d, i) => {
      const share = num(d.value) / total
      const sweep = share * Math.PI * 2
      const end = angle + sweep
      const fill = seriesFill(input.theme, i, input.id, d.color)
      const stroke = seriesStroke(input.theme, i, d.color)

      // A single slice is a full circle. An arc whose endpoints coincide collapses to nothing, and a
      // near-coincident one (cx - 0.01) draws a lopsided blob with a notch — so a whole circle is
      // built from TWO half-arcs instead, and a whole ring from two of those with `evenodd`.
      const ring = (r: number, sweepFlag: 0 | 1) =>
        `M${c(cx)} ${c(cy - r)} A${c(r)} ${c(r)} 0 1 ${sweepFlag} ${c(cx)} ${c(cy + r)} ` +
        `A${c(r)} ${c(r)} 0 1 ${sweepFlag} ${c(cx)} ${c(cy - r)} Z`
      const path =
        slices.length === 1
          ? inner > 0
            ? `<path d="${ring(radius, 1)} ${ring(inner, 0)}" fill="${fill}" fill-rule="evenodd" ` +
              `stroke="${stroke}" stroke-width="1"></path>`
            : `<circle cx="${c(cx)}" cy="${c(cy)}" r="${c(radius)}" fill="${fill}" stroke="${stroke}" stroke-width="1"></circle>`
          : arcPath(cx, cy, radius, inner, angle, end, fill, stroke)

      // Percentage sits on the slice only when the slice is big enough to hold it legibly.
      //
      // Colour draws white on a saturated fill. Mono CANNOT: the fill is a hatch on white, so white
      // text disappears into the tile gaps. It gets dark text on a solid white chip instead — the
      // chip is what makes it readable, a halo alone still breaks up over the hatch lines.
      const mid = angle + sweep / 2
      const labelR = inner > 0 ? (radius + inner) / 2 : radius * 0.62
      const lx = cx + Math.cos(mid) * labelR
      const ly = cy + Math.sin(mid) * labelR
      const pct = `${Math.round(share * 100)}%`
      const onSlice =
        share >= 0.08
          ? input.theme === 'mono'
            ? `<rect x="${c(lx - pct.length * 3.4 - 3)}" y="${c(ly - 8)}" width="${c(pct.length * 6.8 + 6)}" height="15" rx="2.5" ` +
              `fill="#ffffff" stroke="${INK}" stroke-width="0.7"></rect>` +
              text(lx, ly + 3.5, pct, { 'text-anchor': 'middle', fill: INK, 'font-size': 10, 'font-weight': '600' })
            : text(lx, ly + 3.5, pct, {
                'text-anchor': 'middle',
                fill: '#ffffff',
                'font-size': 10,
                'font-weight': '600',
                stroke: 'rgba(0,0,0,0.35)',
                'stroke-width': '0.6',
                'paint-order': 'stroke',
              })
          : ''

      angle = end
      return path + onSlice
    })
    .join('')

  // Legend is a column beside the pie — categories here are names ("Consumables"), not short codes,
  // and a row legend wraps unpredictably at print width.
  const legendX = cx + radius + 26
  const rows = slices
    .map((d, i) => {
      const y = top + 16 + i * 18
      const share = Math.round((num(d.value) / total) * 100)
      return (
        `<rect x="${c(legendX)}" y="${c(y - 9)}" width="11" height="11" rx="2" ` +
        `fill="${seriesFill(input.theme, i, input.id, d.color)}" stroke="${seriesStroke(input.theme, i, d.color)}" stroke-width="1"></rect>` +
        text(legendX + 17, y, `${d.label} — ${formatValue(num(d.value), input)} (${share}%)`, { fill: INK })
      )
    })
    .join('')

  return frame(input, width, height, arcs + rows)
}

function arcPath(
  cx: number, cy: number, outer: number, inner: number,
  start: number, end: number, fill: string, stroke: string,
): string {
  const large = end - start > Math.PI ? 1 : 0
  const x1 = cx + Math.cos(start) * outer
  const y1 = cy + Math.sin(start) * outer
  const x2 = cx + Math.cos(end) * outer
  const y2 = cy + Math.sin(end) * outer

  if (inner <= 0) {
    return `<path d="M${c(cx)} ${c(cy)} L${c(x1)} ${c(y1)} A${c(outer)} ${c(outer)} 0 ${large} 1 ${c(x2)} ${c(y2)} Z" ` +
      `fill="${fill}" stroke="${stroke}" stroke-width="1"></path>`
  }

  const x3 = cx + Math.cos(end) * inner
  const y3 = cy + Math.sin(end) * inner
  const x4 = cx + Math.cos(start) * inner
  const y4 = cy + Math.sin(start) * inner
  return `<path d="M${c(x1)} ${c(y1)} A${c(outer)} ${c(outer)} 0 ${large} 1 ${c(x2)} ${c(y2)} ` +
    `L${c(x3)} ${c(y3)} A${c(inner)} ${c(inner)} 0 ${large} 0 ${c(x4)} ${c(y4)} Z" ` +
    `fill="${fill}" stroke="${stroke}" stroke-width="1"></path>`
}


/* ────────────────────────── shared internals ──────────────────────────
 * `print-charts-advanced.ts` builds the gauge, radar, treemap, heatmap and ranked-bar renderers on
 * exactly these helpers rather than its own copies — the palette, the HTML escaping and the SVG
 * frame are the three things that must never diverge between the two files.
 */
export const INK_COLOR = INK
export const MUTED_COLOR = MUTED
export const GRID_COLOR = GRID
export const AXIS_COLOR = AXIS
export const round2 = c
export { esc, text as svgText, frame as buildFrame }
export const monoPatternDefs = patternDefs
export const seriesFillFor = seriesFill
export const seriesStrokeFor = seriesStroke
