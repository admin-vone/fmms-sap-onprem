/**
 * Print renderers for the Reports module's distinctive chart types.
 *
 * Split from `print-charts.ts` purely for size — same rules apply verbatim and are repeated here
 * because they are the constraints that break silently:
 *   • presentation attributes only; never a <style> block or a style="" carrying url(...), both of
 *     which `sanitizeReportHtml` strips;
 *   • every generated id is namespaced by the chart's own id, because one document holds many charts;
 *   • inline <svg>, never <img src="data:...">, so the output is vector at the printer's resolution.
 *
 * Each function mirrors an on-screen component in `components/reports/charts/` so the printed report
 * shows the same chart the user was looking at when they pressed the button.
 */

import {
  type ChartOptions,
  type ChartTheme,
  buildFrame,
  emptyChartBody,
  esc,
  monoPatternDefs,
  seriesFillFor,
  seriesStrokeFor,
  svgText,
  INK_COLOR,
  MUTED_COLOR,
  GRID_COLOR,
  round2 as c,
} from './print-charts'
import { REPORT_RAMP } from './palette'

const TITLE_FONT = 12

/* ─────────────────────────── gauge ─────────────────────────── */

/**
 * A bounded percentage as a 220° arc, mirroring `KpiGauge`.
 * The arc stops short of a full ring for the same reason it does on screen: 95% and 100% are
 * indistinguishable as complete circles, and availability lives in exactly that range.
 */
export function renderGauge(
  opts: ChartOptions & { value: number; max?: number; caption?: string; suffix?: string },
): string {
  const width = opts.width ?? 330
  const height = opts.height ?? 190
  const max = opts.max ?? 100
  const pct = max > 0 ? Math.max(0, Math.min(100, (opts.value / max) * 100)) : 0

  const top = opts.caption ? TITLE_FONT + 10 : 6

  /*
   * ANGLES ARE IN SVG SPACE, WHERE Y GROWS DOWNWARD.
   *
   * That inverts the usual reading: 90° is the BOTTOM of the circle and 270° is the top. Carrying the
   * on-screen Recharts values across (start 200°, end -20°) drew the sweep the long way round through
   * the bottom, so a 99% gauge rendered as two disconnected arcs with a gap over the top.
   *
   * A speedometer opening at the bottom therefore runs from 160° (lower-left) UP through 270° (top)
   * to 380° ≡ 20° (lower-right) — increasing, so it passes over the top rather than under.
   */
  const START = (160 * Math.PI) / 180
  const END = (380 * Math.PI) / 180
  const SIN_END = Math.sin(START) // 0.342 — how far the open ends drop below the centre

  // Sized from the box rather than guessed, so the stroke can never overlap the caption above it.
  // Horizontal extent is 2r + thickness; vertical is r(1 + sin160°) + thickness; thickness is 0.24r.
  // The 14px allowance is the scale-label row below the open ends; without it the "0" and max
  // captions render past the bottom edge of the SVG and are clipped away.
  const available = height - top - 20
  const radius = Math.max(Math.min((width * 0.92) / 2.24, available / (1 + SIN_END + 0.24)), 18)
  const thickness = Math.max(radius * 0.24, 9)
  const cx = width / 2
  const cy = top + 4 + radius + thickness / 2

  const at = (t: number) => START + (END - START) * t
  const point = (a: number) => [cx + Math.cos(a) * radius, cy + Math.sin(a) * radius] as const

  const arc = (from: number, to: number, stroke: string) => {
    if (to - from < 1e-4) return ''
    const a0 = at(from)
    const a1 = at(to)
    const [x0, y0] = point(a0)
    const [x1, y1] = point(a1)
    const large = a1 - a0 > Math.PI ? 1 : 0
    return (
      `<path d="M${c(x0)} ${c(y0)} A${c(radius)} ${c(radius)} 0 ${large} 1 ${c(x1)} ${c(y1)}" ` +
      `fill="none" stroke="${stroke}" stroke-width="${c(thickness)}" stroke-linecap="round"></path>`
    )
  }

  const track = arc(0, 1, opts.theme === 'mono' ? '#ededed' : '#e8eef0')
  // No value arc at zero: a stub of stroke-linecap at the start reads as a rendering fault, and the
  // figure in the middle already says 0.
  const value = pct > 0 ? arc(0, pct / 100, seriesStrokeFor(opts.theme, 0)) : ''

  const figure = svgText(
    cx,
    cy + radius * 0.16,
    `${opts.value.toLocaleString(undefined, { maximumFractionDigits: 1 })}${opts.suffix ?? '%'}`,
    { 'text-anchor': 'middle', fill: INK_COLOR, 'font-size': c(Math.max(radius * 0.34, 15)), 'font-weight': '600' },
  )

  const [sx, sy] = point(START)
  const [ex, ey] = point(END)
  const scale =
    svgText(sx, sy + thickness / 2 + 11, '0', { 'text-anchor': 'middle', fill: MUTED_COLOR, 'font-size': 9 }) +
    svgText(ex, ey + thickness / 2 + 11, String(max), { 'text-anchor': 'middle', fill: MUTED_COLOR, 'font-size': 9 })

  return buildFrame(opts, width, height, track + value + figure + scale)
}

/* ─────────────────────────── radar ─────────────────────────── */

/** A multi-axis metric profile as one closed shape, mirroring `MetricRadar`. */
export function renderRadar(
  opts: ChartOptions & { data: Array<{ label: string; value: number }> },
): string {
  const width = opts.width ?? 330
  const height = opts.height ?? 260
  const points = opts.data.filter((d) => Number.isFinite(d.value))
  if (points.length < 3) return buildFrame(opts, width, height, emptyChartBody(opts, width, height, 'Not enough axes to plot a profile'))

  const top = opts.caption ? TITLE_FONT + 10 : 6
  const cx = width / 2
  const cy = top + (height - top) / 2
  const radius = Math.min(width, height - top) * 0.32

  const max = Math.max(...points.map((p) => p.value), 1)
  // Angles start at 12 o'clock and run clockwise, same as the on-screen chart.
  const angle = (i: number) => -Math.PI / 2 + (i / points.length) * Math.PI * 2
  const at = (i: number, r: number) => [cx + Math.cos(angle(i)) * r, cy + Math.sin(angle(i)) * r] as const

  // Concentric rings give the shape a scale; without them a radar is an abstract blob.
  const rings = [0.25, 0.5, 0.75, 1]
    .map((f) => {
      const d = points
        .map((_, i) => {
          const [x, y] = at(i, radius * f)
          return `${i === 0 ? 'M' : 'L'}${c(x)} ${c(y)}`
        })
        .join(' ')
      return `<path d="${d} Z" fill="none" stroke="${GRID_COLOR}" stroke-width="1"${f < 1 ? ' stroke-dasharray="2 3"' : ''}></path>`
    })
    .join('')

  const spokes = points
    .map((_, i) => {
      const [x, y] = at(i, radius)
      return `<line x1="${c(cx)}" y1="${c(cy)}" x2="${c(x)}" y2="${c(y)}" stroke="${GRID_COLOR}" stroke-width="1"></line>`
    })
    .join('')

  const shape = points
    .map((p, i) => {
      const [x, y] = at(i, (p.value / max) * radius)
      return `${i === 0 ? 'M' : 'L'}${c(x)} ${c(y)}`
    })
    .join(' ')

  const area =
    `<path d="${shape} Z" fill="${seriesFillFor(opts.theme, 0, opts.id)}" ` +
    `${opts.theme === 'mono' ? '' : 'fill-opacity="0.28" '}stroke="${seriesStrokeFor(opts.theme, 0)}" stroke-width="2"></path>`

  const dots = points
    .map((p, i) => {
      const [x, y] = at(i, (p.value / max) * radius)
      return `<circle cx="${c(x)}" cy="${c(y)}" r="2.8" fill="#ffffff" stroke="${seriesStrokeFor(opts.theme, 0)}" stroke-width="1.6"></circle>`
    })
    .join('')

  const labels = points
    .map((p, i) => {
      const [x, y] = at(i, radius + 15)
      const anchor = Math.abs(x - cx) < 6 ? 'middle' : x > cx ? 'start' : 'end'
      return (
        svgText(x, y + 3, p.label, { 'text-anchor': anchor, fill: MUTED_COLOR, 'font-size': 9.5 }) +
        svgText(x, y + 14, p.value.toLocaleString(undefined, { maximumFractionDigits: 1 }), {
          'text-anchor': anchor, fill: INK_COLOR, 'font-size': 9.5, 'font-weight': '600',
        })
      )
    })
    .join('')

  return buildFrame(opts, width, height, rings + spokes + area + dots + labels)
}

/* ─────────────────────────── treemap ─────────────────────────── */

interface TreemapDatum {
  label: string
  value: number
  color?: string
}

/**
 * Squarified treemap, mirroring `CategoryTreemap`.
 *
 * Squarified rather than a simple slice-and-dice: strips produce long thin slivers whose labels do
 * not fit, and an unlabelled rectangle carries no information on paper where there is no hover.
 */
export function renderTreemap(opts: ChartOptions & { data: TreemapDatum[] }): string {
  const width = opts.width ?? 680
  const height = opts.height ?? 300
  const items = opts.data.filter((d) => Number(d.value) > 0).sort((a, b) => b.value - a.value)
  if (items.length === 0) return buildFrame(opts, width, height, emptyChartBody(opts, width, height))

  const top = opts.caption ? TITLE_FONT + 10 : 6
  const box = { x: 0, y: top, w: width, h: height - top }
  const total = items.reduce((s, d) => s + d.value, 0)

  const rects: Array<TreemapDatum & { x: number; y: number; w: number; h: number }> = []
  let remaining = [...items]
  let area = { ...box }
  let areaTotal = total

  const worst = (row: TreemapDatum[], side: number, scale: number) => {
    const sum = row.reduce((s, r) => s + r.value, 0) * scale
    const max = Math.max(...row.map((r) => r.value)) * scale
    const min = Math.min(...row.map((r) => r.value)) * scale
    const s2 = sum * sum
    return Math.max((side * side * max) / s2, s2 / (side * side * min))
  }

  while (remaining.length > 0) {
    const vertical = area.w >= area.h
    const side = vertical ? area.h : area.w
    const scale = (area.w * area.h) / areaTotal

    const row: TreemapDatum[] = [remaining[0]!]
    while (remaining.length > row.length) {
      const next = remaining[row.length]!
      if (worst([...row, next], side, scale) > worst(row, side, scale)) break
      row.push(next)
    }

    const rowValue = row.reduce((s, r) => s + r.value, 0)
    const thickness = (rowValue * scale) / side
    let offset = vertical ? area.y : area.x

    for (const item of row) {
      const length = (item.value * scale) / thickness
      rects.push(
        vertical
          ? { ...item, x: area.x, y: offset, w: thickness, h: length }
          : { ...item, x: offset, y: area.y, w: length, h: thickness },
      )
      offset += length
    }

    remaining = remaining.slice(row.length)
    areaTotal -= rowValue
    area = vertical
      ? { x: area.x + thickness, y: area.y, w: area.w - thickness, h: area.h }
      : { x: area.x, y: area.y + thickness, w: area.w, h: area.h - thickness }
  }

  const body = rects
    .map((r, i) => {
      const share = Math.round((r.value / total) * 100)
      const fill = seriesFillFor(opts.theme, i, opts.id, r.color)
      const cell =
        `<rect x="${c(r.x + 1)}" y="${c(r.y + 1)}" width="${c(Math.max(r.w - 2, 0))}" height="${c(Math.max(r.h - 2, 0))}" ` +
        `rx="3" fill="${fill}" stroke="${seriesStrokeFor(opts.theme, i, r.color)}" stroke-width="1"></rect>`

      // Labels only where they fit; a clipped label is worse than none.
      if (r.w < 58 || r.h < 30) return cell
      // Mono fills are hatch-on-white, so white label text would disappear into the tile gaps.
      const labelFill = opts.theme === 'mono' ? INK_COLOR : '#ffffff'
      const chip =
        opts.theme === 'mono'
          ? `<rect x="${c(r.x + 5)}" y="${c(r.y + 6)}" width="${c(Math.min(r.w - 10, r.label.length * 6 + 8))}" height="15" rx="2" fill="#ffffff" fill-opacity="0.88"></rect>`
          : ''
      const name =
        r.label.length > Math.floor(r.w / 7) ? `${r.label.slice(0, Math.max(Math.floor(r.w / 7) - 1, 1))}…` : r.label

      return (
        cell + chip +
        svgText(r.x + 9, r.y + 18, name, { 'font-size': 10.5, 'font-weight': '600', fill: labelFill }) +
        (r.h >= 48
          ? svgText(r.x + 9, r.y + 32, `${r.value.toLocaleString()} · ${share}%`, {
              'font-size': 9.5, fill: labelFill, 'fill-opacity': opts.theme === 'mono' ? 1 : 0.9,
            })
          : '')
      )
    })
    .join('')

  return buildFrame(opts, width, height, body)
}

/* ─────────────────────────── activity heatmap ─────────────────────────── */

/** Calendar density grid, mirroring `ActivityHeatmap`: one cell per day, weeks as columns. */
export function renderHeatmap(
  opts: ChartOptions & { data: Array<{ date: string; count: number }> },
): string {
  const width = opts.width ?? 680
  const days = opts.data
    .map((d) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d.date)
      return m ? { date: new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), count: d.count } : null
    })
    .filter((d): d is { date: Date; count: number } => d !== null)
    .sort((a, b) => a.date.getTime() - b.date.getTime())

  const top = opts.caption ? TITLE_FONT + 10 : 6
  if (days.length === 0) {
    const h = opts.height ?? 160
    return buildFrame(opts, width, h, emptyChartBody(opts, width, h, 'No activity recorded for this period'))
  }

  const isoDay = (d: Date) => (d.getDay() + 6) % 7
  const lead = isoDay(days[0]!.date)
  const columns = Math.ceil((lead + days.length) / 7)

  const gutter = 26
  const available = width - gutter - 4
  const cell = Math.max(Math.min(Math.floor(available / columns) - 2, 14), 4)
  const step = cell + 2
  const gridTop = top + 14
  const height = opts.height ?? gridTop + 7 * step + 26

  const max = Math.max(...days.map((d) => d.count), 0)
  // Square-root scale, as on screen: work-order counts are skewed and a linear ramp flattens them.
  const tone = (count: number) => {
    if (count <= 0) return opts.theme === 'mono' ? '#f0f0f0' : '#eef2f3'
    const t = max <= 1 ? 1 : Math.sqrt(count) / Math.sqrt(max)
    const idx = Math.min(REPORT_RAMP.length - 1, Math.max(0, Math.round(t * (REPORT_RAMP.length - 1))))
    if (opts.theme === 'mono') {
      // Even ramp from light to near-black; hatching is unreadable at 13px so density carries it.
      const shade = Math.round(232 - (idx / (REPORT_RAMP.length - 1)) * 190)
      const hex = shade.toString(16).padStart(2, '0')
      return `#${hex}${hex}${hex}`
    }
    return REPORT_RAMP[idx]!
  }

  let body = ''
  const monthMarks: string[] = []
  let lastMonth = -1

  days.forEach((d, i) => {
    const pos = lead + i
    const col = Math.floor(pos / 7)
    const row = pos % 7
    const x = gutter + col * step
    const y = gridTop + row * step
    body += `<rect x="${c(x)}" y="${c(y)}" width="${cell}" height="${cell}" rx="2" fill="${tone(d.count)}"></rect>`

    const m = d.date.getMonth()
    if (m !== lastMonth && row <= 6) {
      lastMonth = m
      monthMarks.push(
        svgText(x, gridTop - 4, d.date.toLocaleString('default', { month: 'short' }), {
          'font-size': 9, fill: MUTED_COLOR,
        }),
      )
    }
  })

  const dayLabels = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun']
    .map((l, i) => (l ? svgText(gutter - 5, gridTop + i * step + cell - 2, l, { 'text-anchor': 'end', 'font-size': 8.5, fill: MUTED_COLOR }) : ''))
    .join('')

  // A density grid without a scale is decoration, so the legend is not optional.
  const legendY = gridTop + 7 * step + 14
  let legend = svgText(gutter, legendY, `${days.reduce((s, d) => s + d.count, 0).toLocaleString()} work items · busiest day ${max}`, {
    'font-size': 9.5, fill: MUTED_COLOR,
  })
  const swatchStart = width - (REPORT_RAMP.length + 1) * 12 - 34
  legend += svgText(swatchStart - 6, legendY, 'Less', { 'text-anchor': 'end', 'font-size': 9, fill: MUTED_COLOR })
  ;[0, ...REPORT_RAMP.map((_, i) => i + 1)].forEach((_, i) => {
    const count = i === 0 ? 0 : (i / REPORT_RAMP.length) * max
    legend += `<rect x="${c(swatchStart + i * 12)}" y="${c(legendY - 8)}" width="10" height="10" rx="2" fill="${tone(count)}"></rect>`
  })
  legend += svgText(swatchStart + (REPORT_RAMP.length + 1) * 12 + 4, legendY, 'More', { 'font-size': 9, fill: MUTED_COLOR })

  return buildFrame(opts, width, height, monthMarks.join('') + dayLabels + body + legend)
}

/* ─────────────────────────── horizontal ranked bar ─────────────────────────── */

/** Ranked horizontal bars, mirroring `RankedBar` — category names read straight, never rotated. */
export function renderHorizontalBar(
  opts: ChartOptions & { data: Array<{ label: string; value: number; color?: string }> },
): string {
  const width = opts.width ?? 680
  const rows = opts.data.filter((d) => Number.isFinite(d.value))
  if (rows.length === 0) {
    const h = opts.height ?? 200
    return buildFrame(opts, width, h, emptyChartBody(opts, width, h))
  }

  const top = opts.caption ? TITLE_FONT + 10 : 6
  const barH = 20
  const gap = 10
  const height = opts.height ?? top + rows.length * (barH + gap) + 12

  const labelW = Math.min(Math.max(...rows.map((r) => r.label.length)) * 6.2 + 10, width * 0.34)
  const valueW = 58
  const trackW = Math.max(width - labelW - valueW - 8, 40)
  const max = Math.max(...rows.map((r) => r.value), 1)

  const body = rows
    .map((r, i) => {
      const y = top + i * (barH + gap)
      const w = Math.max((r.value / max) * trackW, r.value > 0 ? 2 : 0)
      const label =
        r.label.length > Math.floor(labelW / 6.2)
          ? `${r.label.slice(0, Math.floor(labelW / 6.2) - 1)}…`
          : r.label
      return (
        svgText(labelW - 8, y + barH / 2 + 3.5, label, { 'text-anchor': 'end', fill: INK_COLOR, 'font-size': 10.5 }) +
        `<rect x="${c(labelW)}" y="${c(y)}" width="${c(trackW)}" height="${barH}" rx="3" fill="${opts.theme === 'mono' ? '#f4f4f4' : '#eef2f3'}"></rect>` +
        `<rect x="${c(labelW)}" y="${c(y)}" width="${c(w)}" height="${barH}" rx="3" ` +
        `fill="${seriesFillFor(opts.theme, i, opts.id, r.color)}" stroke="${seriesStrokeFor(opts.theme, i, r.color)}" stroke-width="0.8"></rect>` +
        svgText(labelW + trackW + 8, y + barH / 2 + 3.5, `${opts.valuePrefix ?? ''}${r.value.toLocaleString()}${opts.valueSuffix ?? ''}`, {
          fill: INK_COLOR, 'font-size': 10.5, 'font-weight': '600',
        })
      )
    })
    .join('')

  return buildFrame(opts, width, height, body)
}

/* ─────────────────────────── threshold bar ─────────────────────────── */

/**
 * A bounded measure against a target, mirroring `ThresholdBar`.
 *
 * The semantic colour is passed as the series OVERRIDE rather than written into the rect, so the
 * mono theme still resolves through `seriesStrokeFor` and comes out a true neutral. Writing
 * `#10b981` here directly would put one green bar in an otherwise black-and-white document.
 */
export function renderThresholdBar(
  opts: ChartOptions & {
    value: number
    target?: number
    max?: number
    bands?: [number, number]
    targetLabel?: string
  },
): string {
  const width = opts.width ?? 330
  // Shorter than the gauge it sits beside on purpose: this mark is three stacked rows, and padding
  // it to the gauge's 190 leaves a band of dead paper under it in the printed document.
  const height = opts.height ?? 150
  const max = opts.max ?? 100
  const target = opts.target ?? 95
  const [badTop, warnTop] = opts.bands ?? [85, 95]
  const suffix = opts.valueSuffix ?? '%'

  const clamped = Math.max(0, Math.min(max, opts.value))
  const tone = clamped >= warnTop ? '#10b981' : clamped >= badTop ? '#f59e0b' : '#ef4444'

  const top = opts.caption ? TITLE_FONT + 10 : 6
  const trackY = top + 62
  const trackH = 22
  const barH = 11
  const at = (v: number) => (Math.max(0, Math.min(max, v)) / max) * width

  const figure = svgText(
    0,
    top + 34,
    `${opts.value.toLocaleString(undefined, { maximumFractionDigits: 1 })}${suffix}`,
    { fill: opts.theme === 'mono' ? INK_COLOR : tone, 'font-size': 27, 'font-weight': '600' },
  )
  const targetNote = svgText(width, top + 34, `${opts.targetLabel ?? 'target'} ${target}${suffix}`, {
    'text-anchor': 'end',
    fill: MUTED_COLOR,
    'font-size': 10.5,
  })

  const band = (from: number, to: number, fill: string) =>
    `<rect x="${c(at(from))}" y="${c(trackY)}" width="${c(at(to) - at(from))}" height="${trackH}" fill="${fill}"></rect>`

  const bands =
    `<g>` +
    band(0, badTop, '#dcdcdc') +
    band(badTop, warnTop, '#eaeaea') +
    band(warnTop, max, '#f5f5f5') +
    `</g>`

  const measure =
    clamped > 0
      ? `<rect x="0" y="${c(trackY + (trackH - barH) / 2)}" width="${c(at(clamped))}" height="${barH}" rx="2" ` +
        `fill="${seriesStrokeFor(opts.theme, 0, tone)}"></rect>`
      : ''

  const rule =
    `<rect x="${c(at(target) - 1)}" y="${c(trackY - 4)}" width="2" height="${trackH + 8}" rx="1" fill="${INK_COLOR}"></rect>`

  const scale =
    svgText(0, trackY + trackH + 16, `0${suffix}`, { fill: MUTED_COLOR, 'font-size': 9.5 }) +
    svgText(width, trackY + trackH + 16, `${max}${suffix}`, {
      'text-anchor': 'end',
      fill: MUTED_COLOR,
      'font-size': 9.5,
    })

  return buildFrame(opts, width, height, figure + targetNote + bands + measure + rule + scale)
}

/* ─────────────────────────── proportion bar ─────────────────────────── */

/**
 * A composition as one full-width stacked bar, mirroring `ProportionBar`.
 *
 * Replaces a pie for this data because the maintenance mix routinely resolves to a SINGLE category,
 * which a pie draws as an undifferentiated complete circle.
 */
export function renderProportionBar(
  opts: ChartOptions & { data: Array<{ name: string; value: number; color?: string }>; totalLabel?: string },
): string {
  const width = opts.width ?? 330
  const height = opts.height ?? 190
  const rows = opts.data.filter((d) => Number.isFinite(d.value) && d.value > 0)
  if (rows.length === 0) return buildFrame(opts, width, height, emptyChartBody(opts, width, height))

  const total = rows.reduce((s, d) => s + d.value, 0)
  const top = opts.caption ? TITLE_FONT + 10 : 6
  const barY = top + 56
  const barH = 34
  const GAP = 2

  const totalText =
    svgText(0, top + 34, total.toLocaleString(), { fill: INK_COLOR, 'font-size': 27, 'font-weight': '600' }) +
    svgText(total.toLocaleString().length * 15 + 8, top + 34, opts.totalLabel ?? '', {
      fill: MUTED_COLOR,
      'font-size': 11,
    })

  let x = 0
  const segments = rows
    .map((r, i) => {
      const share = (r.value / total) * 100
      // The gap is taken out of the segment, not added between them, or the bar overruns the box.
      const w = Math.max((r.value / total) * width - (i === 0 ? 0 : GAP), 1)
      const left = x + (i === 0 ? 0 : GAP)
      x = left + w
      const label =
        share >= 18
          ? svgText(left + w / 2, barY + barH / 2 + 4, `${Math.round(share)}%`, {
              'text-anchor': 'middle',
              fill: '#ffffff',
              'font-size': 11,
              'font-weight': '600',
            })
          : ''
      return (
        `<rect x="${c(left)}" y="${c(barY)}" width="${c(w)}" height="${barH}" rx="3" ` +
        `fill="${seriesFillFor(opts.theme, i, opts.id, r.color)}" ` +
        `stroke="${seriesStrokeFor(opts.theme, i, r.color)}" stroke-width="0.8"></rect>` +
        label
      )
    })
    .join('')

  const legend = rows
    .map((r, i) => {
      const y = barY + barH + 20 + i * 16
      return (
        `<rect x="0" y="${c(y - 7)}" width="8" height="8" rx="2" ` +
        `fill="${seriesFillFor(opts.theme, i, opts.id, r.color)}" ` +
        `stroke="${seriesStrokeFor(opts.theme, i, r.color)}" stroke-width="0.8"></rect>` +
        svgText(14, y, r.name, { fill: MUTED_COLOR, 'font-size': 10.5 }) +
        svgText(width, y, r.value.toLocaleString(), {
          'text-anchor': 'end',
          fill: INK_COLOR,
          'font-size': 10.5,
          'font-weight': '600',
        })
      )
    })
    .join('')

  return buildFrame(opts, width, height, totalText + segments + legend)
}

/** Re-exported so consumers import one module. */
export type { ChartOptions, ChartTheme }
export { monoPatternDefs, esc }
