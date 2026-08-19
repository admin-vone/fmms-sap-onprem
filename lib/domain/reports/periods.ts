/**
 * The ONE definition of a reporting period: its window, and the buckets a series is drawn in.
 *
 * WHY THIS EXISTS. The window and the buckets used to be computed in two unrelated places and they
 * disagreed. `getTimeRangeFilters` returned `now - 180 days` (≈ 3 Feb) while `generateCostTrendData`
 * bucketed six *calendar* months (Mar–Aug), so February's records were fetched, counted in the
 * headline total, and belonged to no bucket. The page showed Maintenance Costs $5,390 above a Cost
 * Trend reading 0 for every month. Deriving the window FROM the buckets removes that class of bug:
 * there is no second definition left to drift from.
 *
 * Everything downstream — the fetch window, the headline aggregates and every chart series — must
 * come from one `Period`. Do not reintroduce a local date ladder inside a chart function.
 */

export type Granularity = 'hour' | 'day' | 'week' | 'month' | 'quarter';

export type PeriodPreset = 'realtime' | 'week' | 'month' | 'quarter' | '6months' | 'year';

export type PeriodSpec = { preset: PeriodPreset } | { from: string; to: string };

export interface Bucket {
  /** Stable identity for diffing/testing; never shown to a user. */
  key: string;
  /** Axis label — "Mar", "Week 3", "08-12". */
  label: string;
  start: Date;
  /** Exclusive upper bound, clamped so a period never extends into the future. */
  end: Date;
}

export interface Period {
  /** ISO instant of the first bucket's start — the fetch window's lower bound. */
  startDate: string;
  /** ISO instant of the last bucket's end — the fetch window's upper bound. */
  endDate: string;
  buckets: Bucket[];
  granularity: Granularity;
  /** Human range for the report cover — "1 Mar – 1 Aug 2026". */
  label: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Parse a date-only string as a LOCAL calendar day, never as UTC midnight.
 *
 * `new Date('2026-03-01')` is UTC midnight, which in Singapore (UTC+8) is 08:00 on the 1st — so a
 * range starting "1 March" would silently drop anything logged in the first eight hours of that day.
 * This is the same timezone trap that made stock transactions uncreatable before 08:00 daily
 * (STATE.md §2); it is a data bug, not a formatting preference.
 */
function parseLocalDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  return Number.isNaN(date.getTime()) ? null : date;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

const MONTH_LABEL = (date: Date) => date.toLocaleString('default', { month: 'short' });

/** Granularity is chosen from the span alone, so every preset and custom range uses one ladder. */
function granularityFor(spanMs: number): Granularity {
  const days = spanMs / DAY_MS;
  if (days <= 2) return 'hour';
  if (days <= 14) return 'day';
  if (days <= 92) return 'week';
  if (days <= 731) return 'month';
  return 'quarter';
}

function buildBuckets(start: Date, end: Date, granularity: Granularity): Bucket[] {
  const buckets: Bucket[] = [];

  const push = (bStart: Date, bEnd: Date, label: string) => {
    // Clamp to the requested window so the first and last buckets are never wider than the period.
    const s = bStart < start ? start : bStart;
    const e = bEnd > end ? end : bEnd;
    if (e <= s) return;
    buckets.push({ key: s.toISOString(), label, start: s, end: e });
  };

  if (granularity === 'hour') {
    // Four-hour blocks aligned to the calendar day, so "08-12" means the same thing every day.
    //
    // Aligned UP, not down: a rolling 24-hour window starting mid-block would otherwise produce a
    // seventh bucket carrying the SAME label as the first ("12-16" at both ends of the axis). The
    // window is the buckets, so trimming the leading part-block shortens the period honestly rather
    // than orphaning rows — and the period's own label states the real range.
    const aligned = new Date(start.getFullYear(), start.getMonth(), start.getDate(), Math.floor(start.getHours() / 4) * 4);
    let cursor = aligned < start ? new Date(aligned.getTime() + 4 * 60 * 60 * 1000) : aligned;
    while (cursor < end) {
      const next = new Date(cursor.getTime() + 4 * 60 * 60 * 1000);
      const from = String(cursor.getHours()).padStart(2, '0');
      const to = String(next.getHours() === 0 ? 24 : next.getHours()).padStart(2, '0');
      push(cursor, next, `${from}-${to}`);
      cursor = next;
    }
    return buckets;
  }

  if (granularity === 'day') {
    let cursor = startOfDay(start);
    while (cursor < end) {
      const next = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
      push(cursor, next, cursor.toLocaleString('default', { day: 'numeric', month: 'short' }));
      cursor = next;
    }
    return buckets;
  }

  if (granularity === 'week') {
    // Weeks run from the period's own start, not from a Sunday — the last bucket then always ends
    // at "now" rather than trailing a partial calendar week nobody asked for.
    let cursor = startOfDay(start);
    let index = 1;
    while (cursor < end) {
      const next = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 7);
      push(cursor, next, `Week ${index}`);
      cursor = next;
      index += 1;
    }
    return buckets;
  }

  if (granularity === 'month') {
    let cursor = startOfMonth(start);
    while (cursor < end) {
      const next = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      push(cursor, next, MONTH_LABEL(cursor));
      cursor = next;
    }
    return buckets;
  }

  let cursor = new Date(start.getFullYear(), Math.floor(start.getMonth() / 3) * 3, 1);
  while (cursor < end) {
    const next = new Date(cursor.getFullYear(), cursor.getMonth() + 3, 1);
    push(cursor, next, `Q${Math.floor(cursor.getMonth() / 3) + 1} ${String(cursor.getFullYear()).slice(-2)}`);
    cursor = next;
  }
  return buckets;
}

function formatRangeLabel(start: Date, end: Date): string {
  const day = (d: Date) => d.toLocaleString('default', { day: 'numeric', month: 'short' });
  const sameYear = start.getFullYear() === end.getFullYear();
  return sameYear
    ? `${day(start)} – ${day(end)} ${end.getFullYear()}`
    : `${day(start)} ${start.getFullYear()} – ${day(end)} ${end.getFullYear()}`;
}

/** Window for a preset, anchored on `now`. Presets keep the meanings the Reports page already shows. */
function windowForPreset(preset: PeriodPreset, now: Date): { start: Date; end: Date } {
  switch (preset) {
    case 'realtime':
      return { start: new Date(now.getTime() - DAY_MS), end: now };
    case 'week':
      return { start: startOfDay(new Date(now.getTime() - 6 * DAY_MS)), end: now };
    case 'quarter':
      return { start: startOfDay(new Date(now.getTime() - 89 * DAY_MS)), end: now };
    case '6months':
      // Six calendar months INCLUDING the current partial one, so the axis reads Mar…Aug in August.
      return { start: new Date(now.getFullYear(), now.getMonth() - 5, 1), end: now };
    case 'year':
      return { start: new Date(now.getFullYear(), now.getMonth() - 11, 1), end: now };
    case 'month':
    default:
      return { start: startOfDay(new Date(now.getTime() - 29 * DAY_MS)), end: now };
  }
}

export function isCustomSpec(spec: PeriodSpec): spec is { from: string; to: string } {
  return 'from' in spec;
}

/**
 * Build the period every part of a report derives from.
 *
 * An invalid or inverted custom range falls back to the 6-month preset rather than throwing: this is
 * called from a request handler, and a malformed query string must not 500 the Reports page.
 */
export function buildPeriod(spec: PeriodSpec, now: Date = new Date()): Period {
  let start: Date;
  let end: Date;

  if (isCustomSpec(spec)) {
    const from = parseLocalDate(spec.from);
    const to = parseLocalDate(spec.to);
    if (!from || !to || from > to) {
      return buildPeriod({ preset: '6months' }, now);
    }
    start = from;
    // The "to" day is inclusive: a user picking 1–31 Mar means the whole of the 31st.
    end = new Date(to.getFullYear(), to.getMonth(), to.getDate() + 1);
    // A period never reaches into the future — an empty tail would draw as a run of honest-looking
    // zeros for months that have not happened yet.
    if (end > now) end = now;
    if (end <= start) end = new Date(start.getTime() + DAY_MS);
  } else {
    const w = windowForPreset(spec.preset, now);
    start = w.start;
    end = w.end;
  }

  const granularity = granularityFor(end.getTime() - start.getTime());
  const buckets = buildBuckets(start, end, granularity);

  // The window IS the buckets. Nothing is fetched that no bucket can hold.
  const windowStart = buckets.length > 0 ? buckets[0]!.start : start;
  const windowEnd = buckets.length > 0 ? buckets[buckets.length - 1]!.end : end;

  return {
    startDate: windowStart.toISOString(),
    endDate: windowEnd.toISOString(),
    buckets,
    granularity,
    label: formatRangeLabel(windowStart, windowEnd),
  };
}

/**
 * Read a period out of a request's query string.
 * `from`/`to` win when both are present; otherwise `timeRange` selects a preset.
 */
export function periodFromQuery(
  params: { get(name: string): string | null },
  now: Date = new Date(),
): Period {
  const from = params.get('from');
  const to = params.get('to');
  if (from && to) return buildPeriod({ from, to }, now);

  const raw = params.get('timeRange') ?? 'month';
  const presets: PeriodPreset[] = ['realtime', 'week', 'month', 'quarter', '6months', 'year'];
  const preset = presets.includes(raw as PeriodPreset) ? (raw as PeriodPreset) : 'month';
  return buildPeriod({ preset }, now);
}

/** Index a dated row into its bucket. Returns -1 when the row falls outside the period. */
export function bucketIndexFor(buckets: Bucket[], date: Date | null): number {
  if (!date || Number.isNaN(date.getTime())) return -1;
  const t = date.getTime();
  for (let i = 0; i < buckets.length; i++) {
    const b = buckets[i]!;
    if (t >= b.start.getTime() && t < b.end.getTime()) return i;
  }
  return -1;
}

/** The date a record is attributed to, using the same precedence everywhere. */
export function recordDate(row: any): Date | null {
  const raw = row?.completedDate || row?.transactionDate || row?.loggedDateTime || row?.createdAt;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Keep only the rows a bucket could hold, so headline totals and series see the same set. */
export function withinPeriod<T>(rows: T[], period: Period): T[] {
  if (period.buckets.length === 0) return [];
  const from = period.buckets[0]!.start.getTime();
  const to = period.buckets[period.buckets.length - 1]!.end.getTime();
  return rows.filter((row) => {
    const d = recordDate(row);
    if (!d) return false;
    const t = d.getTime();
    return t >= from && t < to;
  });
}
