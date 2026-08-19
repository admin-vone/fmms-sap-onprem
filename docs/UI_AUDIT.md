# UI consistency audit — FMMS 360

**29 Jul 2026.** Full-codebase audit of every module's list page, form and shared-component usage, against
the question: *does this look and behave like one production enterprise application?*

**It does not, and the gap is wider than the symptoms that prompted the audit.**

| Dimension | Distinct implementations |
|---|---|
| Page shell | **5** |
| Header wrapper class strings | **~12** |
| Filter idioms | **6** |
| Row interaction models | **4** |
| Pagination implementations | **5** |
| Loading idioms | **7** |
| Empty-state idioms | **5** |
| Form validation mechanisms | **5** |
| Dialog widths | **8** |
| Sticky form footers, out of 27 forms | **0** |

Root cause: **there was no written standard.** No `DESIGN.md`, no `PRODUCT.md`, no design-system directory.
Every module was free to invent, and every module did. `DESIGN.md` now exists and pins each pattern; this
document is the evidence behind it.

**Removable duplicated code: ~1,860 LOC. Dead zero-importer code: 1,756 LOC.** Combined ≈ 3,600 LOC, 5.9% of
`components/`.

Claims are tagged `[verified]` where opened directly during this audit, `[measured]` for counts from a
full-repo pass. Screenshots live in `docs/ui-audit/screenshots/`.

---

# PART A — Common issues

Ranked by user impact, worst first.

## A1. Form action buttons are never reachable — 0 of 27 forms pin their footer

The user's original complaint, confirmed and worse than described.

- **`grep "sticky" components/ app/` returns 12 hits, all of them `<TableHeader className="sticky top-0">`.
  No form footer anywhere is `sticky bottom-0`, `fixed`, or outside its scroll container.** `[measured]`
- **24 forms** put the button row *inside* the element carrying `overflow-y-auto`, so it scrolls away.
- **3 forms put the buttons at the TOP with no bottom row at all** `[verified]`:
  - `components/ticket-creation-form.tsx:338` — above **~1,000 lines** of fields in a
    `max-w-6xl max-h-[90vh] overflow-y-auto` dialog. Fill the last field, scroll the entire form back up.
  - `components/asset-edit-form.tsx:689` — above 6 tabs of content.
  - `components/asset-creation-form.tsx:457` — above 5 tabs.

Two forms had the structure to fix this for free and did not:

- `components/safety-inspection/safety-inspection-schedule-form.tsx:982` — buttons sit **inside** a
  `<ScrollArea>` that closes at `:1002`. Moving them one line down pins them.
- `components/notice-board/notice-board-form.tsx:630` — the dialog is deliberately `overflow-hidden`
  (`app/notice-board/page.tsx:672`) and the `<form>` owns the `max-h-[70vh] overflow-y-auto` scroller, yet
  the buttons went inside it.

**One fix covers all of it:** give `components/ui/dialog.tsx` a scrollable body slot and make `DialogFooter`
(`:70-81`) `sticky bottom-0 bg-background border-t z-10`. 24 forms fixed by one component edit.

## A2. Three dialogs cannot scroll at all — their Save button is unreachable

Worse than the scroll-back problem, and not previously reported. `[verified]`

`app/employees/page.tsx:606`, `app/locations/page.tsx:546` and `app/asset-types/page.tsx:259` are all:

```tsx
<DialogContent className="sm:max-w-[425px]">
```

No `max-h`. No `overflow-y-auto`. `components/ui/dialog.tsx:41` centres with
`fixed top-[50%] translate-y-[-50%]`, so a body taller than the viewport is clipped off **both** edges with
no scrollbar and no way to reach it. The employee dialog contains **~270 lines of fields**.

## A3. Two dialogs have no visible way out

`[verified]` `components/ui/dialog.tsx:48`:

```tsx
<DialogPrimitive.Close className="absolute right-4 top-4 ...">
  {/* <X className="h-4 w-4" /> */}
  <span className="sr-only">Close</span>
</DialogPrimitive.Close>
```

The close icon is **commented out**, leaving a zero-content button with only a screen-reader label. That is
survivable where a Cancel button exists — but `app/locations/page.tsx:713` and `app/asset-types/page.tsx:356`
have **no Cancel button at all** (`grep -c Cancel` → 0). Those two dialogs offer a sighted user no visible
dismiss control whatsoever.

## A4. Four different row-interaction models, and three are broken

The user's second complaint. `[verified]`

| Model | Modules |
|---|---|
| Whole row clickable | parts, maintenance (schedules + records), safety-inspection **schedules**, daily-log, meeting-minutes |
| Only a cell/link/button clickable | assets, tickets, employees, shift-details, locations, sap-parts, notice-board |
| Action menu → "View Details" only | **stock-transactions**, safety-inspection **records** |
| **No detail affordance at all** | **departments** |

Three outright defects:

- **`app/departments/page.tsx:714`** — `<TableRow className="hover:bg-muted/50 transition-colors">` with **no
  handler**, and the action menu (`:733-743`) offers only Edit and Delete. **There is no way to view a
  department.**
- **`components/safety-inspection/safety-inspection-record-table-enhanced.tsx:175`** —
  `<TableRow className="cursor-pointer hover:bg-muted/50">` with **no onClick**. The pointer lies; the only
  way in is the action menu at `:249`.
- **`app/meeting-minutes/page.tsx:405`** — the exact opposite: `<TableRow onClick={...}>` with **no
  `cursor-pointer`**. The affordance works but is invisible.

Plus **duplicated affordances**: parts, maintenance and daily-log ship *both* a row click *and* a "View
Details" menu item — the same action twice.

Only `sap-parts` gets it right, and documents why: `components/sap-parts/sap-parts-table.tsx:117-130` uses a
real `<button>` with an `aria-label` and a written note that a clickable `<tr>` is a keyboard/focus bug.

## A5. Content jumps horizontally when data loads — 5 modules

The loading branch and the loaded branch use different gutters in the **same file**. `[verified]`

| Module | loading | loaded |
|---|---|---|
| departments | `px-6` `:380` | `px-2` `:421` |
| employees | `px-6` `:533` | none `:574` |
| shift-details | `px-6` `:561` | `px-2` `:598` |
| locations | centred, no gutter `:488` | `px-3` `:499` |
| reports | `p-6` `:291` | `p-4 sm:p-6` `:321` |

## A6. Page shell — 5 idioms, 5 gutters

Only **6 of 17** modules use the full `PageLayout > PageHeader > PageContent`. The rest: `PageLayout` with a
hand-rolled div (safety-inspection, daily-log, calendar), `PageHeader` nested inside a hand div with
`PageContent` unused (meeting-minutes), `PageHeader` **commented out** (stock-history), or fully hand-rolled
(departments, employees, shift-details, locations, reports).

`className="space-y-3 animate-fade-in px-6 py-0"` appears **13 times across 9 files** `[measured]` — a second
page layout that was never named. With near-miss variants, **17 hand-rolled roots all trying to be the same
thing**.

## A7. Headers — 3 title idioms, ~12 wrapper strings, 1 module with no title

- `h1 text-3xl font-bold tracking-tight` — the majority.
- `h2 text-2xl font-bold tracking-tight` — `components/stock-transactions/stock-transaction-list.tsx:337`.
- `text-2xl sm:text-3xl` — `app/reports/page.tsx:325`, the only responsive title.
- **No title at all** — `app/stock-history/page.tsx:252-259`. `[verified]` The `PageHeader` is commented out,
  and the commented block contains the *correct* `h1 text-3xl` markup. Someone disabled the right thing.

Subtitles are `text-muted-foreground` everywhere except `app/sap-parts/page.tsx:89`, which uses
`text-sm text-slate-500`.

Action-button placement has 4 idioms: right-aligned in the header (12 modules), **in the tabs row**
(safety-inspection `:294-317`), **in the filter card header** (meeting-minutes `:490-508`), and none at all
(sap-parts, stock-history).

## A8. Filters — 6 idioms, 25% extracted, 5 grid column counts

| Idiom | Modules |
|---|---|
| A — search + "Filters" toggle | employees, shift-details, locations, calendar (no search input) |
| B — always-visible titled glass-card | parts, safety-inspection, sap-parts |
| C — inline toolbar, no card | departments, assets, maintenance, notice-board, reports |
| D — Collapsible + chevron | tickets, daily-log |
| B-variant — untitled plain Card | stock-transactions `:359` |
| F — card header doubling as toolbar + actions | meeting-minutes `:286` |

**Only 4 of 16 filtering surfaces are extracted** into a `*-filters.tsx`; 12 pages inline the JSX
`[measured]`. Grid column counts: 3, 4, 6, role-conditional 3-or-4 (`daily-log:376` — the only
role-dependent grid), or none. Four asset sub-pages (`equipment`/`facilities`/`products`/`tools`, `:43`) are
literal clones differing only by placeholder text.

## A9. ~1,860 LOC of duplication `[measured]`

| Concern | Shared impl | Adopters | Hand-rolled | Duplicated LOC |
|---|---|---|---|---|
| Pagination | `table-pagination.tsx` (85) | 3 | 10 blocks / 8 files | **558** |
| Delete confirm | `confirm-dialog.tsx` (115) | 9 | 11 blocks / 10 files | **350** |
| List filter bar | none | — | 12 inline + 4 clones | **~700** |
| Page shell | `page-layout.tsx` (35) | 24 files | 17 roots | **~120** |
| Table empty state | `TableEmptyRow` (23) | **1 module** | 9 tables | **~85** |
| Table loading | `TableSkeletonRows` (37) | 4 | 6 tables + 2 with none | **~50** |

The 5-page sliding-window algorithm is copy-pasted **9 times** outside the shared helper. **Three visually
different paginators ship today**: numbered `ui/pagination`, plain Button rows, and Prev/Next with no page
numbers (`notice-board:558-578`).

Self-documenting irony: `table-pagination.tsx:16-22` claims "5 modules already share byte-for-byte" and
`confirm-dialog.tsx:24` says "the 11 screens already using that pattern" — actual adopters are 3 and 9. The
shared components were built; the migration was abandoned half-done.

`components/common/log-tracking-tab.tsx` is itself a shared component (5 importers) that hand-rolls 58 LOC of
pagination instead of importing its sibling from the same directory.

## A10. 63% of colour classes bypass the token layer `[measured]`

**2,306 hardcoded** colour classes vs **1,370 token** uses. Token usage is concentrated in one class —
`text-muted-foreground` alone is 71% of it. `bg-card` (5 uses) and `border-border` (2) are effectively unused
despite being the semantically correct tokens.

The consequence: **`app/globals.css:1035-1127` is a 93-line block of `!important` dark-mode overrides** for
hardcoded palette classes (`.dark .text-gray-900`, `.dark .bg-blue-50`, …). `[verified]` It exists purely to
compensate for components not using tokens. The file carries **183 `!important` declarations** in total.

`tailwind.config.ts` has **no spacing scale and no fontSize/fontFamily extension** — which is precisely why
page gutters drift between `px-6`, `px-3`, `px-2`, `p-6` and `p-4 sm:p-6`.

## A11. 1,756 LOC of zero-importer code `[measured]`

19 files with no importers. Two need a product decision rather than deletion:

- **`components/header.tsx`** (210 LOC) — a complete global search bar ("Search assets, work orders,
  employees…", `:99`), fully built, never mounted. `client-layout.tsx` mounts `notice-board-header` instead.
- **`components/mode-toggle.tsx`** (27 LOC) — `theme-provider` *is* wired, so the app has working themes
  with no user-facing switch.

Also `components/ui/glass-wrapper.tsx` (51 LOC, a glass-surface abstraction that lost to the `.glass-card`
CSS class now used in 48 files) and `components/sap-parts/sap-mirror-notice.tsx` (47 LOC). The remaining
1,421 LOC is unused shadcn scaffolding, safe to delete.

---

# PART B — Per-module list pages

**Reference implementation: `sap-parts`.** The only module conforming on every dimension — full shell,
extracted titled filters, shared pagination, shared skeleton and empty states, keyboard-safe row target.
Copy it.

**Furthest from standard: `stock-history` / `stock-transactions`.** No page title, `h2 text-2xl`, plain
non-glass Card, full-screen overlay spinner, and a hand-rolled empty row duplicating the shared component
that was copied *from* it.

| Module | Shell | Header | Filters | Table | Row → detail | Pagination | Loading | Stats | Empty |
|---|---|---|---|---|---|---|---|---|---|
| **sap-parts** | full ✅ | h1, no actions | B extracted ✅ | own ✅ | button ✅ | shared ✅ | shared ✅ | 4-col ✅ | shared ✅ |
| **parts** | full ✅ | h1 ✅ | B extracted ✅ | own | row + **dup menu** | **none** | LoadingSpinner | inline 3-col | bespoke |
| **assets** | full ✅ | h1 ✅ | C inline | own | cell Link | bespoke | shared ✅ | none | bespoke, outside table |
| **tickets** | full ✅ | h1 ✅ | D collapsible | own ×2 | cell + menu | bespoke | shared ✅ | none | bespoke, outside |
| **maintenance** | full ✅ | h1 ✅ | C, no grid | own ×2 | row + **dup menu** | bespoke | LoadingSpinner | 4-col | full-card |
| **notice-board** | full ✅ | h1 ✅ | C inline | **no table** | card title | **Prev/Next only** | Loader2 | none | bespoke |
| **safety-inspection** | PageLayout only | **icon-led, actions in tabs** | B inline | own ×2 | **schedules row / records menu** | **plain Buttons** | Skeleton | 4-col | full-card |
| **daily-log** | PageLayout only | h1 ✅ | D collapsible | **inline** | row + **dup menu** | plain Buttons | LoadingSpinner | none | bespoke |
| **calendar** | PageLayout only | h1 ✅ | A, no search | **no table** | event dialog | n/a | CalendarSkeleton | badge | bespoke |
| **meeting-minutes** | header nested in div | **actions in filter card** | **F unique** | **inline** | **onClick, no cursor** | plain Buttons | **two loaders** | inline 4-col | bespoke |
| **stock-history** | **PageHeader commented** | **no title** | delegated | delegated | delegated | delegated | delegated | none | delegated |
| **stock-transactions** | own root | **h2 text-2xl** | B-variant, untitled | **inline, no glass** | **menu only** | shared ✅ | **fullscreen overlay** | none | bespoke |
| **departments** | hand-rolled | h1 ✅ | C, search only | **inline** | **NONE** | **none** | shimmer | none | outside table |
| **employees** | hand-rolled | h1 ✅ | A toggle, 3-col | **inline** | menu + name cell | bespoke, **no window** | shimmer + Loader2 | widget 3-col | bespoke |
| **shift-details** | hand-rolled | h1 ✅ | A extracted | own | name button | shared ✅ | shimmer | widget 3-col | outside table |
| **locations** | hand-rolled | h1 ✅ | A + titled panel | **inline** | name cell | bespoke | Loader2 | none | bespoke |
| **reports** | hand-rolled, `p-*` | **responsive title** | single Select | **no table** | n/a | none | shimmer, 3-card | in tabs | bespoke |

Per-module notes worth acting on:

- **departments** — the only module with no way to view a record. Also no pagination at all.
- **employees** — pagination `:223-289` has **no page window**, so a large employee list renders every page
  link. Two loaders on one page.
- **meeting-minutes** — the only module with two loading states for one page (`:216` and `:382`), and the
  only one whose filter card header doubles as the action bar.
- **safety-inspection** — the only icon-led bordered header; its schedules and records tabs use **different**
  row models, so the same screen teaches two behaviours.
- **stock-transactions** — the only table not wrapped in `glass-table`; only module with a fullscreen
  overlay spinner.

---

# PART C — Forms

27 forms audited. Container, button placement, stickiness, labels, validation, submit state.

## C1. Button placement and stickiness

| Placement | Count | Forms |
|---|---|---|
| Bottom only | 20 | most dialogs |
| **Top only, no bottom row** | **3** | asset-creation `:457`, asset-edit `:689`, **ticket-creation `:338`** |
| Both | 1 | feedback `:318` + `:385` |
| Per-card | 2 | profile, settings |
| **Sticky / pinned** | **0** | — |

Only **12 of 23** bottom-button forms use a real `<DialogFooter>`; the other 9 use an ad-hoc
`<div className="flex justify-end …">` with drifting spacing (`gap-2` vs `space-x-3` vs `space-x-4`, some
with `pt-4 border-t`, some without).

**Worst scroll-back offenders**, ranked by content length below the button × frequency of use:

1. `components/ticket-creation-form.tsx:338` — ~1,000 lines below the buttons, no bottom escape.
2. `components/asset-edit-form.tsx:689` — 6 tabs; every tab switch leaves Update off-screen above.
3. `components/asset-creation-form.tsx:457` — 5 tabs, same shape.
4. `components/safety-inspection/safety-inspection-schedule-form.tsx:982` — ~450 lines inside a ScrollArea,
   compounded by `alert()` validation that dismisses and leaves you where you were.
5. `app/employees/page.tsx:861` — footer in a **non-scrollable** dialog (A2): unreachable, not inconvenient.
6. `components/daily-log-activity/daily-log-activity-form.tsx:839` (~460 lines above) and
   `components/parts/part-form.tsx:689` (~560 lines above).

## C2. Five validation mechanisms coexist

| Mechanism | Count | Examples |
|---|---|---|
| zod + react-hook-form + shadcn `<Form>` | 2 | notice-board `:84`, banner `:35` |
| react-hook-form, no zod | 1 | stock-transaction `:74` |
| Hand-rolled `useState` + inline red text | 6 | parts (31 markers), employees (16), departments (16), locations (13) |
| **Native `alert()`** | 1 | **`safety-inspection-schedule-form.tsx:386-420` — nine sequential blocking alerts** |
| Toast only, or nothing | 6 | maintenance-schedule (0 error markup), maintenance-record, daily-log, shift-detail (0 errors, 0 toasts), add-leave, add-overtime, asset-types |

Two different summary-block styles also exist: a **blue** "Form Validation Status" card
(`components/asset-creation-form/validation-summary.tsx:20-27`) and a **red** "Please fix the following
errors" card (`meeting-minutes-form.tsx:339-345`).

## C3. Six forms allow double-submit

No `disabled` and no spinner on the primary button: `maintenance-schedule-form.tsx:161`,
`maintenance-record-form.tsx:873`, `safety-inspection-schedule-form.tsx:997`,
`safety-inspection-record-form.tsx:881`, `parts/part-form.tsx:693`, `app/asset-types/page.tsx:357`.

Of the 19 that do have a submit state, only 6 show a real spinner; the rest swap the label to "Saving…".

Also inert: `app/settings/page.tsx:305` and `:468` are `<Button>Save Changes</Button>` with **no handler at
all** — two buttons that do nothing.

## C4. Five button-label vocabularies

Primary is on the right in all 27 — order is consistent. Labels are not:

1. **Create/Update** — `Create Asset`, `Create Ticket`, `Create Schedule`, `Update Part`, …
2. **Save** — `Save Shift Detail`, `Save Employee`, `Save Department`, `Save Location`, `Save Asset Type`
3. **Submit** — `Submit Maintenance Record`, `Submit Request`, `Submit Feedback`
4. **Complete** — `Complete Inspection` / `Update Inspection`
5. **One-offs** — `Schedule Overtime`, `Start Work`, `Update Status`, `Duplicate`

Inconsistent edit handling: `app/departments/page.tsx:680` says `Save Department` in **both** create and edit
mode, while locations, employees and asset-types correctly swap to `Update …`.

## C5. Dialog geometry

**8 different widths**: `max-w-7xl`, `max-w-6xl`, `max-w-4xl`, `max-w-2xl`, `sm:max-w-[700px]`,
`sm:max-w-[600px]`, `sm:max-w-[525px]` / `[500px]` / `[425px]`, `max-w-md`. Heights are mostly
`max-h-[90vh]`, with `max-h-[95vh]` (safety record `:499`) and `max-h-[70vh]` (notice-board `:280`) as
outliers — plus the three with no height constraint at all (A2).

---

# PART D — What to fix, in order

Ordered by user pain per unit of work. **Nothing here has been done** — this document changes no code.

| # | Fix | Effort | Impact |
|---|---|---|---|
| 1 | Sticky `DialogFooter` + scrollable body in `components/ui/dialog.tsx` | **1 file** | Fixes the scroll-back complaint across **24 forms** |
| 2 | Add `max-h` + `overflow-y-auto` to the 3 broken dialogs; restore the close `<X/>`; add Cancel to locations + asset-types | 4 files | Makes currently **unreachable** Save buttons reachable |
| 3 | Fix the 3 broken row affordances (departments has none; safety records lie; meeting-minutes hides) | 3 files | Removes dead ends |
| 4 | Move the 3 top-only button groups to the (now sticky) footer | 3 files | Fixes the worst offenders |
| 5 | Align loading/loaded gutters in the 5 jumping modules | 5 files | Kills the layout jump |
| 6 | Adopt `TablePagination` everywhere | 8 files | **−473 LOC**, one paginator instead of three |
| 7 | Adopt `ConfirmDialog` everywhere | 10 files | **−290 LOC** |
| 8 | Adopt `TableEmptyRow` + `TableSkeletonRows` everywhere | 9 files | **−135 LOC**; also fixes parts + shift-details, which show **no loading state at all** |
| 9 | Un-comment `stock-history`'s PageHeader; normalise the 3 title idioms | 3 files | Every page gets a title |
| 10 | Migrate the 12 non-adopting pages onto `PageLayout` | 12 files | **−120 LOC**, consistent scroll |
| 11 | Extract `<ModuleFilters>` for the 12 inline modules | 12 files | **−500 LOC** |
| 12 | Build the 10 missing `/<module>/[id]` detail routes | 10 routes | Completes the row-click standard |
| 13 | Delete 17 zero-importer files; decide on `header.tsx` + `mode-toggle.tsx` | 19 files | **−1,756 LOC** |
| 14 | Token migration; add a spacing scale; delete the `!important` block | wide | Unblocks dark mode |

Items 1–5 are the ones the user feels daily and together touch **18 files**.

⚠️ **Sequencing note:** every one of these is a visible change to a screen TYJ already uses. They should not
ride the pending security deploy — that batch is verified and should ship on its own.
