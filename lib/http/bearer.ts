import { NextRequest } from 'next/server'

/**
 * The caller's bearer token, for forwarding to Express.
 *
 * The two tiers authenticate differently: Next verifies the JWT and loads the Employee from the DB,
 * Express trusts the token's claims. A proxy route must therefore forward the ORIGINAL token —
 * `x-user-*` headers are not an authentication mechanism, they are forgeable by anyone who can
 * reach port 5001 (which docker-compose publishes on the LAN).
 *
 * Routes that sent `x-user-*` without the token are exactly why `/api/parts/stats` and
 * `/api/assets/stats` have never worked: Express wants a Bearer token and 401s.
 */
export function getBearerToken(request: NextRequest): string | undefined {
  const authHeader = request.headers.get('authorization')
  return authHeader?.replace('Bearer ', '') || request.cookies.get('auth-token')?.value
}

/** `Authorization` header for a proxied call, or `{}` when the caller had no token. */
export function authHeader(request: NextRequest): Record<string, string> {
  const token = getBearerToken(request)
  return token ? { Authorization: `Bearer ${token}` } : {}
}
