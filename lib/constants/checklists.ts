/**
 * The canonical checklist-library module list.
 *
 * It lives here rather than in the route because a Next route file may only export handlers and a
 * fixed set of config names — exporting anything else is a build error, not a style issue
 * (`.next/types` rejects it). It is also the repo's rule for enums: one definition, imported, never
 * hand-written per call site.
 *
 * Consumers: `models/Checklist.ts` (the Mongoose enum), `app/api/checklists/route.ts` (validation),
 * `lib/checklists-api.ts` (the browser type).
 */
export const CHECKLIST_MODULES = ['maintenance', 'safety'] as const

export type ChecklistModule = (typeof CHECKLIST_MODULES)[number]

export function isChecklistModule(value: string): value is ChecklistModule {
  return (CHECKLIST_MODULES as readonly string[]).includes(value)
}

/** Matches the item-description cap both consuming schedule models already enforce. */
export const CHECKLIST_MAX_TEXT = 200
