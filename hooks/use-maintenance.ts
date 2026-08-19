import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { maintenanceApi } from '@/lib/maintenance-api';
import { fetchAllPages } from '@/lib/fetch-all-pages';
import { MAX_PAGE_SIZE } from '@/lib/pagination';
import type { MaintenanceRecord } from '@/types/maintenance';

export const maintenanceKeys = {
  all: ['maintenance'] as const,
  schedules: () => [...maintenanceKeys.all, 'schedules'] as const,
  records: (params: unknown) => [...maintenanceKeys.all, 'records', params] as const,
  recordsAll: () => [...maintenanceKeys.all, 'records'] as const,
  stats: () => [...maintenanceKeys.all, 'stats'] as const,
};

/**
 * Walk every page of the records list and return the endpoint's envelope with all rows merged in,
 * so callers read it like a single-page response. Reports need every record; the list endpoint caps
 * page size, so we page rather than ask for one huge page. (Moved verbatim from maintenance-store.)
 */
async function fetchAllMaintenanceRecords(params: Record<string, any>) {
  let envelope: any = null;

  const records = await fetchAllPages<MaintenanceRecord>(async (page, limit) => {
    const result = await maintenanceApi.records.getAll({ ...params, page, limit });
    if (!envelope) envelope = result;
    return {
      items: result?.data?.records ?? [],
      totalPages: result?.data?.pagination?.totalPages ?? 1,
    };
  });

  const base = envelope as any;
  return { ...base, data: { ...base?.data, records } };
}

export interface RecordQueryOptions {
  dateFilter?: string;
  limit?: number;
  includeAllTime?: boolean;
  page?: number;
  fetchAll?: boolean;
  /** Gate the query — the report only pages through every record while its dialog is open. */
  enabled?: boolean;
}

/**
 * The date filter is applied SERVER-side (a `startDate` bound), not by trimming a fetched page —
 * otherwise the filter would only ever see the current page. Moved verbatim from the store.
 */
export function buildRecordParams(options: RecordQueryOptions = {}): Record<string, any> {
  const currentDateFilter = options.dateFilter || 'all';

  const apiParams: any = {
    limit: Math.min(options.limit || 50, MAX_PAGE_SIZE),
    page: options.page || 1,
    sortBy: 'completedDate',
    sortOrder: 'desc',
  };

  if (currentDateFilter !== 'all' && !options.includeAllTime) {
    const now = new Date();
    let startDate: string | undefined;

    switch (currentDateFilter) {
      case 'yesterday': {
        const yesterday = new Date(now);
        yesterday.setDate(yesterday.getDate() - 1);
        yesterday.setHours(0, 0, 0, 0);
        startDate = yesterday.toISOString();
        break;
      }
      case '7days':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
        break;
      case '30days':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
        break;
      case '2months': {
        const twoMonthsAgo = new Date(now);
        twoMonthsAgo.setMonth(twoMonthsAgo.getMonth() - 2);
        startDate = twoMonthsAgo.toISOString();
        break;
      }
      case '6months': {
        const sixMonthsAgo = new Date(now);
        sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
        startDate = sixMonthsAgo.toISOString();
        break;
      }
      case '1year': {
        const oneYearAgo = new Date(now);
        oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
        startDate = oneYearAgo.toISOString();
        break;
      }
    }

    if (startDate) {
      apiParams.startDate = startDate;
    }
  }

  return apiParams;
}

export function useMaintenanceSchedules() {
  return useQuery({
    // Department scoping is the API's job — it reads the caller's department from the JWT.
    queryFn: () =>
      maintenanceApi.schedules.getAll({ limit: 100, sortBy: 'nextDueDate', sortOrder: 'asc' }),
    queryKey: maintenanceKeys.schedules(),
    staleTime: 60 * 1000,
    retry: 2,
  });
}

export function useMaintenanceRecords(options: RecordQueryOptions = {}) {
  const params = buildRecordParams(options);

  return useQuery({
    queryKey: maintenanceKeys.records({ ...params, fetchAll: !!options.fetchAll }),
    queryFn: () =>
      options.fetchAll ? fetchAllMaintenanceRecords(params) : maintenanceApi.records.getAll(params),
    enabled: options.enabled ?? true,
    staleTime: 60 * 1000,
    retry: 2,
  });
}

export function useMaintenanceStats() {
  return useQuery({
    queryKey: maintenanceKeys.stats(),
    queryFn: () => maintenanceApi.stats.getStats(),
    staleTime: 60 * 1000,
  });
}

/** Every maintenance write can move schedules, records AND the stats tiles. Invalidate all three. */
export function useInvalidateMaintenance() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: maintenanceKeys.all });
}

export function useCreateSchedule() {
  const invalidate = useInvalidateMaintenance();

  return useMutation({
    mutationFn: (schedule: any) => maintenanceApi.schedules.create(schedule),
    onSuccess: invalidate,
    onError: (error) => console.error('Error creating schedule:', error),
  });
}

export function useUpdateSchedule() {
  const invalidate = useInvalidateMaintenance();

  return useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: any }) =>
      maintenanceApi.schedules.update(id, updates),
    onSuccess: invalidate,
    onError: (error) => console.error('Error updating schedule:', error),
  });
}

export function useDeleteSchedule() {
  const invalidate = useInvalidateMaintenance();

  return useMutation({
    mutationFn: (id: string) => maintenanceApi.schedules.delete(id),
    onSuccess: invalidate,
    onError: (error) => console.error('Error deleting schedule:', error),
  });
}

export function useCreateRecord() {
  const invalidate = useInvalidateMaintenance();

  return useMutation({
    // Completing a record moves the schedule's next due date, so the schedules list is invalidated
    // too — that is what `get().fetchSchedules()` did inside the old store's addRecord.
    mutationFn: (record: any) => maintenanceApi.records.create(record),
    onSuccess: invalidate,
    onError: (error) => console.error('Error creating record:', error),
  });
}

export function useUpdateRecord() {
  const invalidate = useInvalidateMaintenance();

  return useMutation({
    mutationFn: ({ id, updates }: { id: string; updates: any }) =>
      maintenanceApi.records.update(id, updates),
    onSuccess: invalidate,
    onError: (error) => console.error('Error updating record:', error),
  });
}

export function useVerifyRecord() {
  const invalidate = useInvalidateMaintenance();

  return useMutation({
    mutationFn: ({ id, adminNotes, adminVerifiedBy }: {
      id: string;
      adminNotes: string;
      adminVerifiedBy: string;
    }) => maintenanceApi.records.verify(id, adminNotes, adminVerifiedBy),
    onSuccess: invalidate,
    onError: (error) => console.error('Error verifying record:', error),
  });
}
