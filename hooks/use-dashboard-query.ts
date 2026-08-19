/**
 * The dashboard query KEYS. The hooks that used to live here called
 * `fetchRecentActivities()`, which returned three hardcoded fake activities unconditionally — they
 * had zero consumers and are gone. The live dashboard is `hooks/use-dashboard.ts`.
 */
// Query keys
export const dashboardKeys = {
  all: ['dashboard'] as const,
  stats: () => [...dashboardKeys.all, 'stats'] as const,
  activities: () => [...dashboardKeys.all, 'activities'] as const,
};
