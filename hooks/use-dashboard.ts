import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api';
import { dashboardKeys } from '@/hooks/use-dashboard-query';
import type { DashboardStat, KpiMetrics, QuickAction, RecentActivity } from '@/types/dashboard';

/**
 * The dashboard, replacing `stores/dashboard-store.ts`.
 *
 * The store hand-rolled three raw `fetch()` calls with a hand-built Authorization header, cached the
 * result behind a `lastUpdated` timestamp it compared by hand, and — on a failed activities fetch —
 * displayed three INVENTED activities ("New HVAC Unit added to Building A") as if they were real
 * events. That fabrication is gone: a failed fetch now shows nothing, not fiction.
 *
 * The zeroed stat tiles are kept. They are an empty state, not fabricated content.
 */

const EMPTY_STATS: DashboardStat[] = [
  { title: 'Total Assets', value: '0', change: '0%', iconName: 'Package', color: 'text-blue-600' },
  { title: 'Active Work Orders', value: '0', change: '0%', iconName: 'Wrench', color: 'text-orange-600' },
  { title: 'Departments', value: '0', change: '0%', iconName: 'Building2', color: 'text-green-600' },
  { title: 'Total Employees', value: '0', change: '0%', iconName: 'Users', color: 'text-purple-600' },
];

/** Static navigation shortcuts — never was server data, and the store had no business holding it. */
export const QUICK_ACTIONS: QuickAction[] = [
  { title: 'Add New Asset', iconName: 'Package', color: 'text-blue-600', href: '/assets' },
  { title: 'Create Work Order', iconName: 'Wrench', color: 'text-orange-600', href: '/tickets' },
  { title: 'Schedule Maintenance', iconName: 'Cog', color: 'text-green-600', href: '/maintenance' },
  { title: 'Add Employee', iconName: 'Users', color: 'text-purple-600', href: '/employees' },
];

const STALE_TIME = 60 * 1000; // the store's own cache window was 1 minute

export function useDashboard() {
  const queryClient = useQueryClient();

  const stats = useQuery({
    queryKey: dashboardKeys.stats(),
    queryFn: () => apiClient.get<{ success: boolean; data?: { stats: DashboardStat[] } }>('/dashboard/stats'),
    staleTime: STALE_TIME,
    retry: 2,
  });

  const activities = useQuery({
    queryKey: dashboardKeys.activities(),
    queryFn: () =>
      apiClient.get<{ success: boolean; data?: { activities: RecentActivity[] } }>('/dashboard/activities'),
    staleTime: STALE_TIME,
    retry: 2,
  });

  const kpis = useQuery({
    queryKey: [...dashboardKeys.all, 'kpis'] as const,
    queryFn: () => apiClient.get<{ success: boolean; data?: KpiMetrics }>('/dashboard/kpis'),
    staleTime: STALE_TIME,
    retry: 2,
  });

  return {
    stats: stats.data?.data?.stats ?? EMPTY_STATS,
    recentActivities: activities.data?.data?.activities ?? [],
    kpiMetrics: kpis.data?.data ?? null,
    quickActions: QUICK_ACTIONS,
    isLoading: stats.isLoading || activities.isLoading || kpis.isLoading,
    forceRefresh: () => queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
  };
}
