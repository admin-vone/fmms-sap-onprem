import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  safetyInspectionSchedulesApi,
  safetyInspectionRecordsApi,
} from '@/lib/safety-inspection-api';
import { fetchAllPages } from '@/lib/fetch-all-pages';
import type {
  SafetyInspectionRecord,
  SafetyInspectionSchedule,
} from '@/types/safety-inspection';

/**
 * Safety inspections for the React Query layer, replacing `stores/safety-inspection-store.ts`.
 *
 * ⚠️ The old store fell back to `data/safety-inspection-sample.ts` whenever the API failed, so an
 * outage or a 401 silently painted 26 FABRICATED schedules, records and violations onto a compliance
 * screen. That fallback is deliberately gone (owner ruling, 14 Jul): a failed fetch now surfaces as an
 * error and an empty list, like every other page.
 */

export const safetyKeys = {
  all: ['safety-inspection'] as const,
  schedules: (filters: unknown) => [...safetyKeys.all, 'schedules', filters] as const,
  allSchedules: () => [...safetyKeys.all, 'schedules'] as const,
  records: () => [...safetyKeys.all, 'records'] as const,
  stats: () => [...safetyKeys.all, 'stats'] as const,
};

const EMPTY_PAGINATION = {
  currentPage: 1,
  totalPages: 1,
  totalCount: 0,
  hasNext: false,
  hasPrev: false,
};

/** Mongo returns `_id`; the UI reads `id`. The list endpoints do not normalise it. */
const withId = <T extends { _id?: string; id?: string }>(row: T): T => {
  if (row._id && !row.id) {
    row.id = row._id;
  }
  return row;
};

export interface ScheduleFilterParams {
  search?: string;
  status?: string;
  priority?: string;
  riskLevel?: string;
  frequency?: string;
  page?: number;
  limit?: number;
}

/** Empty strings and "all" are not filters — they must not reach the query string. */
function toApiFilters(filters: ScheduleFilterParams): Record<string, unknown> {
  const apiFilters: Record<string, unknown> = {};

  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== 'all') {
      apiFilters[key] = value;
    }
  });

  return apiFilters;
}

export function useSafetyInspectionSchedules(filters: ScheduleFilterParams = {}) {
  const apiFilters = toApiFilters({ limit: 50, page: 1, ...filters });

  const query = useQuery({
    queryKey: safetyKeys.schedules(apiFilters),
    queryFn: async () => {
      const response = await safetyInspectionSchedulesApi.getAll(apiFilters);
      const pagination = response.data.pagination;

      return {
        schedules: (response.data.schedules ?? []).map(withId) as SafetyInspectionSchedule[],
        pagination: pagination
          ? {
              currentPage: pagination.currentPage || 1,
              totalPages: pagination.totalPages || 1,
              totalCount: pagination.totalCount || 0,
              hasNext: pagination.hasNext || false,
              hasPrev: (pagination as any).hasPrevious || false,
            }
          : EMPTY_PAGINATION,
      };
    },
    staleTime: 60 * 1000,
    retry: 2,
  });

  return {
    ...query,
    schedules: query.data?.schedules ?? [],
    pagination: query.data?.pagination ?? EMPTY_PAGINATION,
  };
}

export function useSafetyInspectionRecords() {
  const query = useQuery({
    queryKey: safetyKeys.records(),
    // Department scoping is the API's job — it reads the caller's department from the JWT.
    queryFn: async () => {
      const response = await safetyInspectionRecordsApi.getAll();
      return (response.data.records ?? []).map(withId) as SafetyInspectionRecord[];
    },
    staleTime: 60 * 1000,
    retry: 2,
  });

  return { ...query, records: query.data ?? [] };
}

export function useSafetyInspectionStats() {
  return useQuery({
    queryKey: safetyKeys.stats(),
    queryFn: async () => (await safetyInspectionSchedulesApi.getStats()).data,
    staleTime: 60 * 1000,
  });
}

/**
 * Every schedule, for the report. Pages through — the list endpoint caps page size.
 * A plain function, not a hook: the report fetches on a button click.
 */
export async function fetchAllSchedulesForReport(
  filters: ScheduleFilterParams = {}
): Promise<SafetyInspectionSchedule[]> {
  const apiFilters = toApiFilters(filters);

  const schedules = await fetchAllPages<any>(async (page, limit) => {
    const response = await safetyInspectionSchedulesApi.getAll({ ...apiFilters, page, limit });

    if (!response.success || !response.data) {
      throw new Error((response as any).error || 'Failed to fetch all schedules');
    }

    return {
      items: response.data.schedules,
      totalPages: (response.data as any).pagination?.totalPages ?? 1,
    };
  });

  return schedules.map(withId);
}

/** A completed inspection moves the schedule's status AND its nextDueDate, so writes invalidate both. */
export function useInvalidateSafetyInspection() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: safetyKeys.all });
}

function useSafetyMutation<TVars>(mutationFn: (vars: TVars) => Promise<any>, context: string) {
  const invalidate = useInvalidateSafetyInspection();

  return useMutation({
    mutationFn,
    onSuccess: invalidate,
    onError: (error) => console.error(`Failed to ${context}:`, error),
  });
}

export function useCreateSafetySchedule() {
  return useSafetyMutation(
    (schedule: any) => safetyInspectionSchedulesApi.create(schedule),
    'add safety inspection schedule'
  );
}

export function useUpdateSafetySchedule() {
  return useSafetyMutation(
    ({ id, updates }: { id: string; updates: any }) => safetyInspectionSchedulesApi.update(id, updates),
    'update safety inspection schedule'
  );
}

export function useDeleteSafetySchedule() {
  return useSafetyMutation(
    (id: string) => safetyInspectionSchedulesApi.delete(id),
    'delete safety inspection schedule'
  );
}

export function useCreateSafetyRecord() {
  return useSafetyMutation(
    (record: any) => safetyInspectionRecordsApi.create(record),
    'add safety inspection record'
  );
}

export function useUpdateSafetyRecord() {
  return useSafetyMutation(
    ({ id, updates }: { id: string; updates: any }) => safetyInspectionRecordsApi.update(id, updates),
    'update safety inspection record'
  );
}

export function useVerifySafetyRecord() {
  return useSafetyMutation(
    ({ id, adminNotes, adminVerifiedBy }: {
      id: string;
      adminNotes?: string;
      adminVerifiedBy?: string;
    }) => safetyInspectionRecordsApi.verify(id, adminNotes, adminVerifiedBy),
    'verify safety inspection record'
  );
}
