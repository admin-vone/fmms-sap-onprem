/**
 * The reports tier fans out to the app's OWN HTTP API to reach Mongo queries running in the same
 * process. That is a bug, not a pattern (docs/ARCHITECTURE_PLAN.md Phase 6) — but until the fan-out
 * is replaced by direct service calls, both helpers live HERE rather than being private to a route,
 * next to lib/fetch-all-pages.ts, which fetchAllInternal already delegates to.
 */
import { fetchAllPages } from '@/lib/fetch-all-pages';

export async function makeInternalAPICall(url: string, headers: Record<string, string>): Promise<any> {
  const startTime = Date.now();
  try {
    const response = await fetch(url, { headers });
    const duration = Date.now() - startTime;
    
    // Monitor API performance (requirement: <200ms)
    if (duration > 200) {
      console.warn(`PERFORMANCE_ALERT: Internal API call to ${url} took ${duration}ms (>200ms threshold)`);
    }
    
    if (!response.ok) {
      console.error(`Internal API call failed: ${url} - Status: ${response.status}`);
      if (response.status === 401) {
        console.error('SECURITY_ALERT: Authentication failed for internal API call');
      }
      return { data: {}, error: response.status };
    }
    
    const data = await response.json();
    console.log(`Internal API call successful: ${url} - Duration: ${duration}ms`);
    return { data, error: null };
  } catch (error) {
    const duration = Date.now() - startTime;
    console.error(`Internal API call error: ${url} - Duration: ${duration}ms`, error);
    return { data: {}, error: 500 };
  }
}

export async function fetchAllInternal(
  buildUrl: (page: number, limit: number) => string,
  itemsKey: string,
  headers: Record<string, string>
): Promise<any[]> {
  return fetchAllPages<any>(async (page, limit) => {
    const result = await makeInternalAPICall(buildUrl(page, limit), headers);
    if (result.error) {
      return { items: [], totalPages: 1 };
    }
    const body = result.data;
    return {
      items: body?.data?.[itemsKey] ?? [],
      totalPages: body?.data?.pagination?.totalPages ?? 1,
    };
  });
}
