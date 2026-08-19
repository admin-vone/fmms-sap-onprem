/**
 * The ONE Reports palette, imported by both the on-screen charts and the print engine.
 *
 * It lives here rather than in either consumer because the printed report is supposed to look like
 * the screen. When the two kept their own arrays, a colour changed on screen and the PDF quietly
 * kept the old one — the class of drift this file exists to make impossible.
 *
 * Ordered for CATEGORICAL use: adjacent entries differ in hue and in lightness, so a reader can
 * separate series 1 from series 2 without counting along a legend, and so the greyscale conversion a
 * mono printer performs keeps them apart too.
 */
export const REPORT_SERIES = [
  '#0891b2', // cyan 600  — primary series, matches the app's teal-forward chrome
  '#f59e0b', // amber 500
  '#8b5cf6', // violet 500
  '#10b981', // emerald 500
  '#ef4444', // red 500
  '#3b82f6', // blue 500
  '#ec4899', // pink 500
  '#64748b', // slate 500
] as const

/** Semantic colours for states that MEAN something — never reused as a categorical slot. */
export const REPORT_SEMANTIC = {
  good: '#10b981',
  warn: '#f59e0b',
  bad: '#ef4444',
  neutral: '#64748b',
  accent: '#0891b2',
} as const

/**
 * Sequential ramp for density (the activity heatmap).
 * Perceptually ordered light → dark so "more" always reads as "darker", including in greyscale.
 */
export const REPORT_RAMP = ['#ecfeff', '#cffafe', '#a5f3fc', '#67e8f9', '#22d3ee', '#0891b2', '#0e7490'] as const

/** Asset condition and work-order status map to meaning, not to a rotating palette. */
export function conditionColor(condition: string): string {
  const key = String(condition).toLowerCase()
  if (key.startsWith('excellent') || key.startsWith('new')) return REPORT_SEMANTIC.good
  if (key.startsWith('good')) return REPORT_SERIES[0]
  if (key.startsWith('fair')) return REPORT_SEMANTIC.warn
  if (key.startsWith('poor') || key.startsWith('critical')) return REPORT_SEMANTIC.bad
  return REPORT_SEMANTIC.neutral
}

export function statusColor(status: string): string {
  const key = String(status).toLowerCase()
  if (key.includes('complete')) return REPORT_SEMANTIC.good
  if (key.includes('progress')) return REPORT_SERIES[0]
  if (key.includes('open') || key.includes('scheduled') || key.includes('pending')) return REPORT_SEMANTIC.warn
  if (key.includes('overdue') || key.includes('fail')) return REPORT_SEMANTIC.bad
  return REPORT_SEMANTIC.neutral
}

/** Pick a colour for series `index`, wrapping the palette. */
export const seriesColor = (index: number): string => REPORT_SERIES[index % REPORT_SERIES.length]!
