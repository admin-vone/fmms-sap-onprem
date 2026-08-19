/**
 * The one query-key registry.
 *
 * Key ARRAYS are preserved byte-for-byte from the three factories that already existed
 * (`use-departments`, `use-employees-query`, `use-dashboard-query`) — React Query caches on the
 * array, so changing a key silently orphans a cache entry. Re-exported here, not redefined.
 *
 * New entities get their keys from `entityKeys()`, which produces the same shape.
 */
export { departmentKeys } from '@/hooks/use-departments';
export { employeeKeys } from '@/hooks/use-employees-query';
export { dashboardKeys } from '@/hooks/use-dashboard-query';

/** The canonical key shape: all → lists → list(filters) → details → detail(id) → stats. */
export const entityKeys = <TEntity extends string>(entity: TEntity) => {
  const all = [entity] as const;

  return {
    all,
    lists: () => [...all, 'list'] as const,
    list: (filters: string) => [...all, 'list', { filters }] as const,
    details: () => [...all, 'detail'] as const,
    detail: (id: string) => [...all, 'detail', id] as const,
    stats: () => [...all, 'stats'] as const,
  };
};

export type EntityKeys = ReturnType<typeof entityKeys>;
