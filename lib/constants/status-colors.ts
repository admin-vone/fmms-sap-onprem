/**
 * The status / priority / risk colour maps, seeded VERBATIM from the values each module renders today.
 *
 * They are NOT unified: two different things are returned across the app — shadcn `<Badge variant>`
 * names ('destructive') and Tailwind class strings ('bg-red-100 text-red-800') — and the domains
 * genuinely disagree about what a status means. Collapsing them into one map would change pixels.
 * What is shared is shared; what is per-domain stays per-domain.
 *
 * Each export mirrors the signature of the local helper it replaces, so call sites do not change.
 */

export type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline';

/** Safety inspections: risk level → Tailwind classes. Shared by 5 files. */
const RISK_LEVEL_CLASSES: Record<string, string> = {
  low: 'bg-green-100 text-green-800',
  medium: 'bg-yellow-100 text-yellow-800',
  high: 'bg-orange-100 text-orange-800',
  critical: 'bg-red-100 text-red-800',
};

export function getRiskLevelColor(riskLevel: string): string {
  return RISK_LEVEL_CLASSES[riskLevel] ?? 'bg-gray-100 text-gray-800';
}

/**
 * Maintenance + safety schedules: priority → Badge variant. Shared by 4 files.
 * `high` is destructive (red) here — this is the correct reading, and the one the ticket
 * list converges onto. A high-priority row must look urgent in the triage view.
 */
const SCHEDULE_PRIORITY_VARIANTS: Record<string, BadgeVariant> = {
  low: 'secondary',
  medium: 'default',
  high: 'destructive',
  critical: 'destructive',
};

export function getSchedulePriorityColor(priority: string): BadgeVariant {
  // Lowercased because the ticket detail page fed it mixed-case values and normalised locally.
  return SCHEDULE_PRIORITY_VARIANTS[priority?.toLowerCase()] ?? 'default';
}

/**
 * Tickets: status → Tailwind classes.
 *
 * Owner ruling (5 Aug 2026): **open = red, completed = blue, verified = green.** Open was blue,
 * which reads as "fine" — it is unattended work and should pull the eye. Completed is done but
 * unchecked; verified is signed off, and only that earns green.
 *
 * Colour is never the only signal: every badge that uses this also renders an icon and the status
 * text, per `DESIGN.md` §3.
 */
const TICKET_STATUS_CLASSES: Record<string, string> = {
  open: 'bg-red-100 text-red-800 border-red-200',
  'in-progress': 'bg-yellow-100 text-yellow-800 border-yellow-200',
  pending: 'bg-orange-100 text-orange-800 border-orange-200',
  completed: 'bg-blue-100 text-blue-800 border-blue-200',
  verified: 'bg-green-100 text-green-800 border-green-200',
  cancelled: 'bg-gray-100 text-foreground border-border',
};

export function getTicketStatusColor(status: string): string {
  return TICKET_STATUS_CLASSES[status?.toLowerCase()] ?? 'bg-gray-100 text-foreground border-border';
}

/** Same statuses as Badge variants, for the surfaces that render a variant rather than classes. */
const TICKET_STATUS_VARIANTS: Record<string, BadgeVariant> = {
  open: 'destructive',
  'in-progress': 'secondary',
  pending: 'outline',
  completed: 'default',
  verified: 'default',
  cancelled: 'outline',
};

export function getTicketStatusVariant(status: string): BadgeVariant {
  return TICKET_STATUS_VARIANTS[status?.toLowerCase()] ?? 'outline';
}

/** Maintenance + safety schedules: status → Badge variant. Shared by 4 files. */
const SCHEDULE_STATUS_VARIANTS: Record<string, BadgeVariant> = {
  active: 'default',
  completed: 'secondary',
  overdue: 'destructive',
  inactive: 'outline',
};

export function getScheduleStatusColor(status: string): BadgeVariant {
  return SCHEDULE_STATUS_VARIANTS[status] ?? 'default';
}

/** Employees / locations: active-inactive status → Badge variant. Shared by 2 files. */
const ENTITY_STATUS_VARIANTS: Record<string, BadgeVariant> = {
  active: 'default',
  inactive: 'secondary',
};

export function getEntityStatusColor(status: string): BadgeVariant {
  return ENTITY_STATUS_VARIANTS[status] ?? 'outline';
}
