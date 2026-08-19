/**
 * Page-size ceiling for the Next-direct-to-Mongo list routes. Mirrors
 * `server/src/utils/pagination.ts` — the two tiers must agree, or the same
 * `limit=10000` request behaves differently depending on which one serves it.
 *
 * Callers that need every row page through (`page=1..totalPages`) instead of
 * asking for one huge page — see `fetchAllPages` in `lib/fetch-all-pages.ts`.
 */
export const MAX_PAGE_SIZE = 100;

/**
 * Clamp a client-supplied `limit` to the ceiling. Use the result for the query's
 * `.limit()`, its `skip`, AND the pagination metadata — computing `totalPages` from
 * the *requested* limit while serving the *capped* one would make paging callers
 * skip rows.
 */
export function capPageSize(limitParam: string | number | null | undefined, defaultLimit: number): number {
  const parsed = typeof limitParam === 'number' ? limitParam : parseInt(limitParam || '', 10);
  const requested = Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : defaultLimit;
  return Math.min(requested, MAX_PAGE_SIZE);
}

export interface ResolvedPagination {
  page: number;
  limit: number;
  skip: number;
}

export function resolvePagination(
  searchParams: URLSearchParams,
  defaultLimit: number
): ResolvedPagination {
  const parsedPage = parseInt(searchParams.get('page') || '', 10);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const parsedLimit = parseInt(searchParams.get('limit') || '', 10);
  const requested = Number.isFinite(parsedLimit) && parsedLimit >= 1 ? parsedLimit : defaultLimit;
  const limit = Math.min(requested, MAX_PAGE_SIZE);

  return { page, limit, skip: (page - 1) * limit };
}

/**
 * THE pagination envelope for NEW list endpoints.
 *
 * Five shapes exist across the current list routes (differing in `totalCount` vs `totalItems`,
 * `hasPrevious` vs `hasPrev`, and whether `itemsPerPage` is present). `app/api/reports/route.ts`
 * page-walks its own API and can only rely on `totalPages`, because that is the ONLY key common
 * to all five — so a shape change anywhere silently truncates a report to page 1.
 *
 * Do not migrate an existing endpoint's shape without checking its consumers: the browser parses
 * these keys by name. Add the canonical keys alongside the old ones first, then remove.
 */
export function buildPagination(page: number, limit: number, totalCount: number) {
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  return {
    currentPage: page,
    totalPages,
    totalCount,
    itemsPerPage: limit,
    hasNext: page < totalPages,
    hasPrevious: page > 1,
  };
}
