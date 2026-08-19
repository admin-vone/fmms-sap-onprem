/**
 * THE Express backend base URL. One declaration, one fallback chain.
 *
 * This replaces 55 local `const SERVER_BASE_URL = ...` declarations that existed under three
 * different names (`SERVER_BASE_URL`, `SERVER_API_URL`, `API_BASE_URL`) with two drifting chains:
 *   43 sites: process.env.SERVER_BASE_URL || 'http://localhost:5001'
 *   10 sites: process.env.SERVER_BASE_URL || process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:5001'
 * The chain below is the superset: when SERVER_BASE_URL is set (docker-compose always sets it) the
 * result is identical for every previous site, so this is behavior-preserving in every deployed path.
 *
 * SERVER-SIDE ONLY. Browser code must never import this — it talks to Next at `/api` via
 * `apiClient` (lib/api.ts). Do not add a NEXT_PUBLIC_* fallback to make this work in the browser.
 */
export const SERVER_BASE_URL =
  process.env.SERVER_BASE_URL ||
  process.env.NEXT_PUBLIC_SERVER_URL ||
  'http://localhost:5001'

/**
 * Bearer token of the incoming request, for forwarding to Express (which authenticates
 * the proxied call independently — see PLAYBOOK: auth has two trust models).
 */
export function getForwardedToken(request: {
  headers: { get(name: string): string | null }
  cookies?: { get(name: string): { value: string } | undefined }
}): string | undefined {
  const authHeader = request.headers.get('authorization')
  return authHeader?.replace('Bearer ', '') || request.cookies?.get('auth-token')?.value
}
