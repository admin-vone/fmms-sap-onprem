/**
 * Employee analytics probe.
 *
 * Every check below fails on the pre-1-Aug-2026 code. They exist because the module had the same
 * three defect classes the Reports rebuild removed, plus one of its own:
 *
 *   1. The headline and the series were computed over DIFFERENT windows (6 months, 12 months,
 *      `.slice(-12)` and a literal `/12` in four separate places), so a figure could count rows no
 *      chart bucket held. Check 1 is the equality that catches it.
 *   2. The 3m/6m/12m selector did nothing — the endpoint accepted no period. Check 3 catches it.
 *   3. "Rating" was computed three different ways for the same employee and displayed as an
 *      independent judgement. Check 5 asserts it is gone everywhere.
 *
 * Env (all optional):
 *   PROBE_NEXT       default http://localhost:3100
 *   PROBE_PASSWORD   default DemoPass!2026
 *   PROBE_USER_*     the four demo accounts
 */

const NEXT = process.env.PROBE_NEXT || 'http://localhost:3100';
const PASSWORD = process.env.PROBE_PASSWORD || 'DemoPass!2026';
const USER_SUPER = process.env.PROBE_USER_SUPER || 'fmmsprobe.super@gmail.com';
const USER_NORMAL = process.env.PROBE_USER_NORMAL || 'fmmsprobe.user@gmail.com';

/** ASRS employee with the largest work history — the one in the reported screenshot. */
const SUBJECT_ID = process.env.PROBE_SUBJECT || '68ae70cc4b8ee603304dae0e';
const SUBJECT_DEPT = 'ASRS';

const PRESETS = ['month', 'quarter', '6months', 'year'];

let pass = 0;
let fail = 0;
const failures = [];

function check(name, condition, detail = '') {
  if (condition) {
    pass += 1;
    console.log(`  PASS  ${name}`);
  } else {
    fail += 1;
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function login(email) {
  const response = await fetch(`${NEXT}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const body = await response.json();
  if (!response.ok || !body.token) {
    throw new Error(`login failed for ${email}: ${response.status} ${JSON.stringify(body).slice(0, 200)}`);
  }
  return body.token;
}

const get = (path, token) =>
  fetch(`${NEXT}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });

async function main() {
  console.log(`\nEmployee analytics probe → ${NEXT}\n`);

  const superToken = await login(USER_SUPER);
  const normalToken = await login(USER_NORMAL);

  // ── 1. headline == sum of series, every preset ────────────────────────────────────────────
  console.log('1. Headline equals the sum of its series');
  const byPreset = {};
  for (const preset of PRESETS) {
    const response = await get(`/api/employees/${SUBJECT_ID}/analytics?timeRange=${preset}`, superToken);
    const body = await response.json();
    check(`${preset}: 200`, response.status === 200, `got ${response.status}`);
    if (response.status !== 200) continue;

    const data = body.data;
    byPreset[preset] = data;

    const seriesTotal = data.activity.reduce((sum, point) => sum + point.total, 0);
    check(
      `${preset}: totalActivities (${data.metrics.totalActivities}) == sum(activity) (${seriesTotal})`,
      data.metrics.totalActivities === seriesTotal,
    );

    const completionTotal = data.completion.reduce((sum, point) => sum + point.total, 0);
    check(
      `${preset}: completion series covers the same rows (${completionTotal})`,
      completionTotal === data.metrics.totalActivities,
    );

    const mixTotal = data.taskMix.reduce((sum, slice) => sum + slice.count, 0);
    check(
      `${preset}: taskMix sums to the headline (${mixTotal})`,
      mixTotal === data.metrics.totalActivities,
    );

    const completedInSeries = data.completion.reduce((sum, point) => sum + point.completed, 0);
    check(
      `${preset}: tasksCompleted (${data.metrics.tasksCompleted}) == sum(completed)`,
      completedInSeries === data.metrics.tasksCompleted,
    );

    // The cumulative line must finish exactly at the headline, or the trend chart tells a different
    // story from the tile above it.
    const lastCumulative = data.activity.length ? data.activity[data.activity.length - 1].cumulative : 0;
    check(
      `${preset}: cumulative ends at the headline (${lastCumulative})`,
      lastCumulative === data.metrics.totalActivities,
    );
  }

  // ── 2. the window is the buckets ──────────────────────────────────────────────────────────
  console.log('\n2. Fetch window is derived from the buckets');
  for (const preset of PRESETS) {
    const data = byPreset[preset];
    if (!data) continue;
    check(
      `${preset}: bucketCount > 0 and matches the activity series`,
      data.period.bucketCount > 0 && data.period.bucketCount === data.activity.length,
      `bucketCount=${data.period.bucketCount} activity=${data.activity.length}`,
    );
    check(
      `${preset}: perBucketAverage uses the real bucket count, not a literal 12`,
      Math.abs(data.metrics.perBucketAverage - data.metrics.totalActivities / data.period.bucketCount) < 0.06,
      `perBucketAverage=${data.metrics.perBucketAverage}`,
    );
  }

  // ── 3. the range control actually changes the answer ──────────────────────────────────────
  console.log('\n3. The period selector changes the response');
  const monthData = byPreset.month;
  const yearData = byPreset.year;
  if (monthData && yearData) {
    check(
      'month and year return different bucket counts',
      monthData.period.bucketCount !== yearData.period.bucketCount,
      `${monthData.period.bucketCount} vs ${yearData.period.bucketCount}`,
    );
    check(
      'month and year return different windows',
      monthData.period.startDate !== yearData.period.startDate,
    );
    check(
      'a wider window cannot hold fewer rows',
      yearData.metrics.totalActivities >= monthData.metrics.totalActivities,
      `year=${yearData.metrics.totalActivities} month=${monthData.metrics.totalActivities}`,
    );
  }

  // Custom range
  const customResponse = await get(
    `/api/employees/${SUBJECT_ID}/analytics?from=2025-10-01&to=2025-12-31`,
    superToken,
  );
  const customBody = await customResponse.json();
  check('custom range: 200', customResponse.status === 200, `got ${customResponse.status}`);
  if (customResponse.status === 200) {
    const data = customBody.data;
    const seriesTotal = data.activity.reduce((sum, point) => sum + point.total, 0);
    check(
      `custom range: headline == sum of series (${data.metrics.totalActivities})`,
      data.metrics.totalActivities === seriesTotal,
    );
    check(
      'custom range: window starts inside the requested range',
      new Date(data.period.startDate) >= new Date('2025-09-30T00:00:00Z'),
      data.period.startDate,
    );
  }

  // ── 4. unmeasured is not zero ─────────────────────────────────────────────────────────────
  console.log('\n4. An unmeasured duration is null, never 0');
  for (const preset of PRESETS) {
    const data = byPreset[preset];
    if (!data) continue;
    const { avgDurationHours, durationSamples } = data.metrics;
    check(
      `${preset}: avgDurationHours is null exactly when no record carries one`,
      (durationSamples === 0) === (avgDurationHours === null),
      `samples=${durationSamples} avg=${avgDurationHours}`,
    );
  }
  {
    const data = byPreset.year;
    if (data) {
      check(
        'completionRate is null only when the period is empty',
        (data.metrics.totalActivities === 0) === (data.metrics.completionRate === null),
        `total=${data.metrics.totalActivities} rate=${data.metrics.completionRate}`,
      );
      const emptyBuckets = data.completion.filter((point) => point.total === 0);
      check(
        `empty buckets carry rate null, not 0% (${emptyBuckets.length} empty)`,
        emptyBuckets.every((point) => point.rate === null),
      );
    }
  }

  // ── 5. rating is gone ─────────────────────────────────────────────────────────────────────
  console.log('\n5. No "rating" survives anywhere in the payloads');
  for (const preset of PRESETS) {
    const data = byPreset[preset];
    if (!data) continue;
    check(`${preset}: analytics payload contains no "rating"`, !JSON.stringify(data).includes('rating'));
  }
  {
    const detailsResponse = await get(`/api/employees/${SUBJECT_ID}/details`, superToken);
    const detailsBody = await detailsResponse.text();
    check(
      'employee details payload contains no "rating"',
      !detailsBody.includes('"rating"'),
    );
  }

  // ── 6. failure paths ──────────────────────────────────────────────────────────────────────
  console.log('\n6. Failure paths');
  const noToken = await get(`/api/employees/${SUBJECT_ID}/analytics?timeRange=year`, null);
  check('no token → 401', noToken.status === 401, `got ${noToken.status}`);

  const crossDept = await get(`/api/employees/${SUBJECT_ID}/analytics?timeRange=year`, normalToken);
  check(
    `normal_user from another department → 403 (subject is ${SUBJECT_DEPT})`,
    crossDept.status === 403,
    `got ${crossDept.status}`,
  );

  const badRange = await get(`/api/employees/${SUBJECT_ID}/analytics?timeRange=nonsense`, superToken);
  check('an unknown preset falls back rather than 500', badRange.status === 200, `got ${badRange.status}`);

  const invertedCustom = await get(
    `/api/employees/${SUBJECT_ID}/analytics?from=2026-05-01&to=2026-01-01`,
    superToken,
  );
  check('an inverted custom range falls back rather than 500', invertedCustom.status === 200, `got ${invertedCustom.status}`);

  console.log(`\n${pass}/${pass + fail} checks passed`);
  if (fail > 0) {
    console.log('\nFAILURES:');
    failures.forEach((f) => console.log(`  - ${f}`));
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('\nPROBE ERROR:', error.message);
  process.exit(1);
});
