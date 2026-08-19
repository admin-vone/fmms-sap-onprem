import { MAX_PAGE_SIZE } from './pagination';

/**
 * Page through a list endpoint and collect every row.
 *
 * List endpoints cap `limit` at MAX_PAGE_SIZE (`lib/pagination.ts`,
 * `server/src/utils/pagination.ts`), so a caller that needs a whole collection
 * — a report, a dropdown, an import-validation lookup — must walk the pages
 * instead of asking for one huge page.
 *
 * `fetchPage` is supplied by the caller because response shapes differ across
 * endpoints (three pagination shapes exist in this repo). It returns that
 * page's rows plus the total page count as the endpoint reported it.
 */
export async function fetchAllPages<T>(
  fetchPage: (page: number, limit: number) => Promise<{ items: T[]; totalPages: number }>,
  options: { maxPages?: number } = {}
): Promise<T[]> {
  const maxPages = options.maxPages ?? 200;

  const first = await fetchPage(1, MAX_PAGE_SIZE);
  const items = [...first.items];

  const reportedPages = first.totalPages || 1;
  const lastPage = Math.min(reportedPages, maxPages);

  if (reportedPages > maxPages) {
    console.warn(
      `fetchAllPages: endpoint reported ${reportedPages} pages, stopping at ${maxPages} — result is truncated`
    );
  }
  if (lastPage <= 1) return items;

  const rest = await Promise.all(
    Array.from({ length: lastPage - 1 }, (_, i) => fetchPage(i + 2, MAX_PAGE_SIZE))
  );
  for (const page of rest) items.push(...page.items);

  return items;
}

/**
 * Browser-side variant for the `fetchAll` hooks and stores: walks every page of
 * a list endpoint and returns the endpoint's own response envelope with the
 * rows of all pages merged into `data[itemsKey]`, so existing consumers read it
 * exactly as they read a single-page response today.
 */
export async function fetchAllListPages(
  path: string,
  params: URLSearchParams,
  itemsKey: string,
  init: RequestInit = {}
): Promise<any> {
  let envelope: any = null;

  // The Authorization header is attached HERE, not left to each caller. Two callers forgot it
  // (`app/parts/page.tsx`, `components/asset-creation-form.tsx`), so their /api/locations call
  // returned 401 — and the global 401 interceptor in `components/auth-guard.tsx` turns any 401
  // into a LOGOUT. Opening the parts page therefore signed the user out. A caller may still
  // override the header by passing its own.
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth-token') : null;
  const authedInit: RequestInit = {
    ...init,
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...init.headers,
    },
  };

  const items = await fetchAllPages<any>(async (page, limit) => {
    const pageParams = new URLSearchParams(params);
    pageParams.set('page', String(page));
    pageParams.set('limit', String(limit));

    const response = await fetch(`${path}?${pageParams.toString()}`, authedInit);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const json = await response.json();
    if (!envelope) envelope = json;

    return {
      items: json?.data?.[itemsKey] ?? [],
      totalPages: json?.data?.pagination?.totalPages ?? 1,
    };
  });

  if (!envelope) return null;

  return {
    ...envelope,
    data: {
      ...envelope.data,
      [itemsKey]: items,
      pagination: {
        ...envelope.data?.pagination,
        currentPage: 1,
        totalPages: 1,
        hasNext: false,
        hasPrevious: false,
      },
    },
  };
}
