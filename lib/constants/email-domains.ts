/**
 * The single list of email domains permitted to hold an FMMS account.
 *
 * 🔴 This existed as THREE divergent copies (the login route, the Next-tier Employee model, and the
 * client-side validator behind the Employees and Departments forms). Adding a domain to only some of
 * them produces a half-open door: on 8 Aug 2026 the login gate was opened for a client contact while
 * `utils/validation.ts` still rejected her address, so the account could not be created through the
 * UI at all — the form returned before any request was sent. One list, imported everywhere.
 *
 * Deliberately free of `server-only` and of any other import: the client-side validator, a Mongoose
 * model and a route handler all need it.
 */
export const ALLOWED_EMAIL_DOMAINS = [
  '@gmail.com',
  '@tyjfood.com',
  // Added 8 Aug 2026 for the TYJ evaluation — their SAP contact's address is on this domain.
  '@acelink-logistics.com',
] as const

/**
 * Exact-domain match. Every entry starts with `@` and every caller checks the single-`@` email
 * format first, so `endsWith` cannot be satisfied by a lookalike such as
 * `x@evil-acelink-logistics.com`. Subdomains are NOT accepted.
 */
export function isAllowedEmailDomain(email: string): boolean {
  const lower = email.trim().toLowerCase()
  return ALLOWED_EMAIL_DOMAINS.some((domain) => lower.endsWith(domain))
}

/** One wording for every layer, so the user sees the same sentence wherever they hit the rule. */
export const ALLOWED_EMAIL_DOMAINS_MESSAGE =
  `Only email addresses with ${ALLOWED_EMAIL_DOMAINS.slice(0, -1).join(', ')} or ` +
  `${ALLOWED_EMAIL_DOMAINS[ALLOWED_EMAIL_DOMAINS.length - 1]} domains are allowed`
