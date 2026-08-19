/**
 * Escape a user-supplied search term before it goes into a `$regex`.
 *
 * Raw user input reaching `RegExp`/`$regex` is not just a style problem: a search
 * for "seal (" makes MongoDB reject the query (error 51091) and the endpoint 500s,
 * and a crafted term can make the regex engine backtrack (ReDoS). Every search
 * endpoint builds its filter from `?search=`, so every one of them must escape it.
 */
export function escapeRegex(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
