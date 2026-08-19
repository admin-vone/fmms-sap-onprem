import { locationsApi } from '@/lib/locations-api';
import { createEntityQueries } from '@/hooks/use-entity-queries';

/**
 * Locations for the React Query layer.
 *
 * Named `-query` because `hooks/use-locations.ts` still exists: a hand-rolled useState/useEffect
 * hook with 6 consumers, which is its own migration (P7 step 7). Do not add consumers to that one.
 */
const locations = createEntityQueries('locations', locationsApi as any);

export const locationKeys = locations.keys;

export const useLocationsQuery = locations.useList;
export const useLocationQuery = locations.useDetail;
export const useCreateLocation = locations.useCreate;
export const useUpdateLocation = locations.useUpdate;
export const useDeleteLocation = locations.useDelete;
