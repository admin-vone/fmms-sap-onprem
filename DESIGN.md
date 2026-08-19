# DESIGN.md — the UI standard for FMMS 360

**Status: NEW, 29 Jul 2026.** Before this file existed there was no written standard, which is why every
module invented its own. Findings that produced it: `docs/UI_AUDIT.md`.

This file is **binding for new and touched UI**, the same way `PLAYBOOK.md` is binding for code. It is not a
migration order — existing screens are converted deliberately, module by module, on the owner's call.

**How to use it:** before writing UI, find the dimension in §2 and copy the named reference implementation.
Do not invent a second way to do something this file already answers.

---

## 1. Product truth (what the design serves)

FMMS 360 is an **operate**-mode application: on-premise maintenance management used daily by TYJ's
maintenance staff, department admins and a super admin. Success is a task completed, not a visitor
persuaded. Therefore:

- **Scanability, consistency and predictability beat expression.** A user who learns one module has learned
  them all. Every inconsistency below is a re-learning tax paid by the same people every day.
- **Density is real.** 96 assets, 367 tickets, 967 SAP rows. Layouts must survive real volume, long text and
  narrow laptop screens — not just seeded demo rows.
- **Brand lives in precision**, not decoration: consistent spacing, aligned columns, honest affordances.

---

## 2. The canonical patterns

Each row names the single correct pattern and the file to copy. `sap-parts` is the overall reference
module — it is the only one that already conforms on every dimension.

### 2.1 Page shell

```
PageLayout > PageHeader > PageContent
```

`components/page-layout.tsx`. `PageContent` is load-bearing: it is the only place the app gets an
independently scrolling content region, so a page that skips it loses its sticky header.

- **One gutter per page, and the loading branch uses the SAME gutter as the loaded branch.** Five modules
  currently change it (`px-6` → `px-2`), so content visibly jumps when data arrives.
- No hand-rolled root `div`. The string `space-y-3 animate-fade-in px-6 py-0` appears 13 times across 9
  files — an unnamed second layout. It is not the standard.
- **`PageContent` owns the vertical rhythm between a page's sections** (`space-y-6`, added 1 Aug 2026).
  Do not add a spacing wrapper of your own around a page's children. Before this, `PageContent` applied
  no gap at all, so each page invented one: `/employees` and `/safety-inspection` used `space-y-6`,
  `/checklists` `space-y-4`, and `/maintenance`, `/tickets`, `/parts` and `/notice-board` used nothing —
  their stats, filter bar and tab strip rendered flush against each other. `space-y` only affects gaps
  *between* siblings, so a page that wraps its content in a single element is unaffected and keeps
  whatever rhythm it chose.

### 2.2 Page header

Reference: `app/parts/page.tsx:73-78`.

```tsx
<PageHeader>
  <div className="flex mt-4 justify-between items-center">
    <div>
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <p className="text-muted-foreground">{subtitle}</p>
    </div>
    <div className="flex items-center gap-3">{actions}</div>
  </div>
</PageHeader>
```

- Title is always `h1 text-3xl font-bold tracking-tight`. Never `h2`, never a responsive title size.
- Subtitle is always `text-muted-foreground`. Never `text-slate-500`.
- Primary actions are always a right-aligned group **in the header** — never relocated into a tabs row or a
  filter card.
- Every list page has a visible title. A commented-out `PageHeader` is a defect, not a style.

### 2.3 Filters

Reference: `components/common/filter-bar.tsx`.

⚠️ **This section was rewritten on 1 Aug 2026 because it described a pattern the app no longer uses.**
It previously required an "always-visible titled `glass-card`. No toggle, no collapsible" — but the
owner asked in session 14 for one consistent search+filter layout, and `FilterBar` shipped instead:
search on the left, a **Filters** toggle beside it, controls in a collapsible panel underneath. It is
now used by 12 files **including `components/parts/parts-filters.tsx`, which this section used to name
as its own reference** — so the rule contradicted its own example. The standard is what shipped.

- Use `FilterBar`. Do not hand-roll a filter card.
- The **search input is part of the bar**, not a separate toolbar.
- The Filters button carries a **count badge** of active filters, so collapsing the panel does not hide
  that filters are applied — the objection the old always-visible rule existed to answer.
- A **Clear** control appears whenever that count is above zero.
- Module-specific controls go in as `children`; give `columns` the grid the module needs.
- Two modules are deliberately **not** converted — `activity-log` and `calendar` filter by select only
  and have no search, so the shared shape would mean adding a search box with nothing behind it.
  Convert them only alongside real search.

### 2.4 Row interaction — one model only

**Clicking a row opens that record's detail page.** Owner ruling, 29 Jul 2026.

- The row target must be **keyboard reachable**. Reference: `components/sap-parts/sap-parts-table.tsx:117-130`
  — a real `<button>` in the first cell with an `aria-label`, plus the written reason a clickable `<tr>` is a
  focus trap. Copy that, not a bare `onClick` on `<TableRow>`.
- The action menu keeps **Edit and Delete only**. Never a "View Details" item — that is the row's job, and
  shipping both means the same action twice.
- `cursor-pointer` and a click handler are a **pair**. One without the other is a bug: a pointer with no
  handler lies to the user; a handler with no pointer hides the affordance. Both exist today.
- Detail lives at `/<module>/[id]`. Four modules already do this; ten still use a dialog and need routes.
  Until a module has its route, its row click opens the existing dialog — the interaction is standard even
  where the surface is not yet.

### 2.5 Tables

- Shared states, always: `TableSkeletonRows` while loading and `TableEmptyRow` when empty, both from
  `components/common/table-states.tsx`, both **inside** the table so the header does not unmount and the
  layout does not jump.
- Empty state text names the filter context ("No parts match these filters"), not just "No data".
- A module's table lives in `components/<module>/<module>-table.tsx`, never inline in `page.tsx`.
- Wrap in `glass-table`.
- Size check: `sap-parts-table.tsx` does a full sortable table in 173 lines. A 400–700 line table is
  re-implementing something shared.

### 2.6 Pagination

`components/common/table-pagination.tsx`, always. It carries the 5-page sliding window.

Three visually different paginators ship today and the window algorithm is copy-pasted nine times. There is
one correct implementation; use it.

### 2.7 Loading

- **In a table** → `TableSkeletonRows`.
- **Route-level boot only** → `LoadingSpinner`. It is a full-page splash that says "Loading FMMS 360"; it is
  wrong inside a table body, a card, or a button.
- **In a button** → `Loader2 h-4 w-4 animate-spin`.
- Nothing else. No `animate-pulse` blocks, no bare "Loading…" text, no full-screen overlay.

### 2.8 Stats cards

If a module shows stats: one `components/<module>/<module>-stats.tsx`, grid
`grid-cols-1 md:grid-cols-2 lg:grid-cols-4`. Not inline in the page, not a second column count.

### 2.9 Dialogs and forms

**This is where the standard is most violated and the user pain is highest.**

- **The footer is sticky.** Action buttons must be reachable without scrolling, from any scroll position.
  Today **zero of 27 forms** pin their footer, and three put the buttons at the *top* above a thousand lines
  of fields.
  The structural fix, to be made once in `components/ui/dialog.tsx`: give the dialog a scrollable body slot
  and make `DialogFooter` (`:70-81`) `sticky bottom-0 bg-background border-t z-10`. One edit pins the footer
  in every dialog form.
- **Every dialog scrolls.** `max-h-[90vh]` plus an `overflow-y-auto` body. Three dialogs today have neither
  and clip their content off both edges of the viewport with no scrollbar — their Save button is
  unreachable, not merely inconvenient.
- **Every dialog has a visible way out.** A `Cancel` button, always, plus a working close affordance.
  `components/ui/dialog.tsx:48` currently has its `<X/>` icon commented out, leaving an invisible button.
- **Buttons:** `Cancel` on the left, primary on the right. Labels are `Create <Thing>` / `Update <Thing>` —
  one verb family. Not Save, not Submit, not Complete, not "Start Work".
- **Submit state:** the primary button is `disabled` during submit and shows `Loader2`. Six forms have no
  submit state at all, so double-submit is possible.
- **Validation:** zod + react-hook-form + shadcn `<Form>` with inline `<FormMessage>`. Reference:
  `components/notice-board/notice-board-form.tsx`. Five mechanisms coexist today, including **nine native
  `alert()` calls** in `safety-inspection-schedule-form.tsx:386-420`. Never use `alert()`.
- **Failure never closes the dialog.** Close and reset belong in the mutation's `onSuccess`; `onError`
  shows a toast and leaves the data intact.
- **Widths** come from a fixed scale, not per-form invention (eight values exist today):

  | Token | Class | Use |
  |---|---|---|
  | sm | `sm:max-w-[480px]` | confirm, status change, single-field |
  | md | `max-w-2xl` | short forms (≤8 fields) |
  | lg | `max-w-4xl` | standard entity forms |
  | xl | `max-w-6xl` | multi-section / tabbed forms |

### 2.10 Colour and spacing tokens

- Use semantic tokens: `bg-card`, `bg-background`, `text-foreground`, `text-muted-foreground`,
  `border-border`, `text-destructive`. **Not** `bg-white`, `text-gray-600`, `border-gray-200`.
- 63% of colour classes currently bypass the token layer, and `app/globals.css:1035-1127` is a 93-line
  `!important` block that exists only to patch dark mode for hardcoded palette classes. Every token
  migration deletes a line of that patch.
- `tailwind.config.ts` has **no spacing scale**, which is why page gutters drift between `px-6`, `px-3`,
  `px-2`, `p-6` and `p-4 sm:p-6`. Add one before the next layout pass.

---

## 3. Quality floor (non-negotiable, no exceptions)

- Touch targets ≥ 44×44px. Visible keyboard focus on every interactive element.
- Text contrast ≥ 4.5:1. Never rely on colour alone to carry meaning.
- Clickable elements get `cursor-pointer` **and** a handler.
- Icon-only buttons get an `aria-label`.
- Every form input has an associated `<label>`.
- `prefers-reduced-motion` respected.
- No emoji as UI icons — SVG only.
- Nothing shifts horizontally when data loads.

---

## 4. Conformance

A module conforms when every row of §2 is satisfiable by pointing at its code. `sap-parts` is the worked
example. `stock-history` / `stock-transactions` is currently furthest from the standard: no page title,
`h2 text-2xl`, a plain non-glass card, a full-screen overlay spinner, and a hand-rolled empty row that
duplicates the shared component it was copied from.

✅ **Dark mode SHIPPED on 1 Aug 2026 and the toggle is mounted** (`components/app-sidebar.tsx:398`).

This section previously said dark mode was out of scope until a token migration landed, on the grounds
that dark cards would arrive before the text followed. That claim was never measured against
`app/globals.css:1030-1140`, a 33-rule `!important` block that already remapped `bg-white`, the grey
text scale and light borders — when someone finally measured, **4 of 323** text nodes failed, not the
predicted wipeout. Believing it instead of checking it blocked the work for two sessions.

What actually shipped: 298 light-only classes across 47 files converted to semantic tokens, a fix to
`--primary-foreground` in dark (98.7% white on a 62.7%-lightness blue — 3.6:1 on every primary button
and badge), and `globals.css` §11b/11c for the `-600` accent shade. **Verified: 0 contrast failures in
both themes across 19 routes and 2,305 text nodes.**

Two standing constraints:
- **The 18 print generators keep their light palette on purpose.** They render standalone HTML for
  white paper; a printed report must not go dark.
- **The `!important` block stays.** It is what carries any surface not yet tokenised.

⚠️ When testing a theme, set the `cmms-theme` localStorage key and reload. Toggling the `.dark` class
after load looks like it works and is silently reverted by `next-themes` after hydration.
