# Seating Lookup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A table pop-up instead of the side panel, plus search by name or ticket number on the Seating page, the Desk and a new "Find a table" view on the scanner.

**Architecture:** Pure search and cache helpers go in `src/lib`. A read-only `GET /api/seating` serves the scanner. The current `SeatingPlan.tsx` is split into shared pieces in `src/app/seating/`:
- `FloorMap`: draws the plan. Dragging works only when `editable`.
- `TableDialog`: a native `<dialog>`.
- `GuestSearch`
- `SeatingView`: the view-only composition, used by the Desk and the scanner.

**Tech Stack:** Next.js 16 (read `node_modules/next/dist/docs/` before writing route or page code), React 19, Tailwind 4, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-seating-lookup-design.md` (follows `2026-12-07-seating-plan-design.md`)

## Global Constraints

- Branch `seating-plan`. No new dependencies. No database or schema changes.
- View-only map: no dragging, no arrow-key moves, no edit controls.
- Scanner data has names, ticket numbers and table ids only: no address, notes or extra columns. It's loaded only when "Find a table" opens.
- The pop-up is a native `<dialog>` opened with `showModal()`. It closes with a ✕ button (aria-label "Close"), Esc, or a click on the backdrop.
- Search: up to 8 results, matching name (any case) or ticket number, by the same rules as the Desk (`matchTicket`). A result shows name, ticket number and "Table {name}" or "Not seated yet".
- On phones the map is never drawn narrower than 560px. It scrolls sideways instead.
- Run `npx vitest run`, `npx tsc --noEmit` and `npx eslint` from **PowerShell**. Under Git Bash, vitest falsely reports "no tests".
- On-screen wording is plain and short.

## Review Focus

1. **A drag must not open the pop-up.** Releasing after dragging a table must not count as a click. Tabbing onto a table selects it but doesn't open the pop-up. Enter or Space does open it. (Task 3; checked in the browser step.)
2. **A search result for a guest with no table** shows "Not seated yet", and picking it opens nothing. (Task 1 test.)
3. **The scanner with no connection.** It shows the saved copy with "Saved copy, may be out of date". With no saved copy, it shows "Can't load the map. Check the connection and try again." (Task 1 cache test; Task 4.)
4. **A guest whose table was deleted** shows as "Not seated yet" in search. (Task 1 test.)
5. **`/api/seating` for a signed-out request** returns 401, not guest names. (Task 2 test.)

---

### Task 1: Search and cache helpers

**Files:**
- Modify: `src/lib/types.ts`, `src/lib/seating.ts`, `src/lib/seating.test.ts`, `src/lib/offline.ts`, `src/lib/offline.test.ts`

**Interfaces:**
- Produces:
  - `type SeatGuest = { ticket: string; name: string; tableId: string }` in types.ts.
  - `type SeatingData = { tables: SeatTable[]; guests: SeatGuest[] }` in types.ts.
  - `searchGuests(guests: SeatGuest[], tables: SeatTable[], query: string, limit = 8): { guest: SeatGuest; table: SeatTable | undefined }[]` in seating.ts. A blank query returns `[]`. Matching uses `matchTicket({ ...g, info: '', checkedInAt: '' }, query, 'all')`. `table` is the guest's table only if it still exists and isn't the stage.
  - `seatingGuests(tickets: Ticket[]): SeatGuest[]` in seating.ts: named tickets only, as `{ ticket, name, tableId }`.
  - In offline.ts: `SEATING_KEY = (event: string) => \`qpass-seating:${event}\``, then `readSeating(s: Read, event: string): SeatingData | null` (null when missing, unparsable or the wrong shape), and `saveSeating(s: ReadWrite, event: string, data: SeatingData): void`, which swallows storage errors.

- [ ] **Step 1: Write the failing tests.**
  - In `seating.test.ts`:
    - `searchGuests` matches a name in any case.
    - It matches a ticket number (`'57'` finds `'0057'`).
    - It returns at most 8 results.
    - A blank query gives `[]`.
    - A guest with `tableId: ''` gives `table: undefined`.
    - A guest whose `tableId` is no longer in `tables` gives `table: undefined`.
    - `seatingGuests` drops unnamed tickets and keeps only the three fields: the result has no `info` key.
  - In `offline.test.ts`, using a `Map`-backed fake storage, as the file already does for the queue: save then read returns the same data. Reading a missing key, `'not json'`, or `'{"tables":1}'` gives `null`. `saveSeating` doesn't throw when `setItem` throws.
- [ ] **Step 2: Run the tests and check they fail.** `npx vitest run src/lib/seating.test.ts src/lib/offline.test.ts` should FAIL.
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Commit** with the message `feat(seating): guest search and saved map helpers`.

### Task 2: `GET /api/seating`

**Files:**
- Create: `src/app/api/seating/route.ts`, `src/app/api/seating/route.test.ts`

**Interfaces:**
- Consumes: `seatingGuests` and `SeatingData` (Task 1), plus `getEvent` and `listTickets` from `@/lib/store` and `currentStaff` from `@/lib/guard`.
- Produces: `GET /api/seating?event=NAME`. It returns `SeatingData` JSON (200). It gives 401 `{ error: 'Sign in first' }` when signed out, 404 `{ error: 'Event not found' }` for an unknown event, and 503 `{ error }` on a store error. It follows `src/app/api/count/route.ts`, with the two lookups run together.

- [ ] **Step 1: Write the failing tests** in the style of `src/app/api/scan/route.test.ts`, mocking `@/lib/store` and `@/lib/guard`:
  - A signed-in scanner gets `{ tables, guests }`. An unnamed ticket is left out, and no guest object has an `info` or `notes` key.
  - Signed out gives 401 with no store call returning names.
  - An unknown event gives 404.
  - A store that throws gives 503.
- [ ] **Step 2: Run the test and check it fails.** `npx vitest run src/app/api/seating` should FAIL.
- [ ] **Step 3: Implement the route.**
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Commit** with the message `feat(seating): read-only seating data for the scanner`.

### Task 3: Shared map, pop-up and search; the Seating page uses them

**Files:**
- Create in `src/app/seating/`: `FloorMap.tsx`, `TableDialog.tsx`, `GuestSearch.tsx`, `SeatingView.tsx`
- Modify: `src/app/admin/seating/SeatingPlan.tsx`

**Interfaces:**
- Consumes: `searchGuests`, `SeatGuest` (Task 1), and the existing `seatedCounts` and `tableName`.
- Produces (all client components):
  - `FloorMap({ tables, counts: Map<string, number>, selected?: string | null, highlight?: string | null, onOpen: (id: string) => void, onSelect?: (id: string) => void, editable?: { onMove(id, x, y): void; onMoveEnd(id, x0, y0, x, y): void } })`. It draws the plan, moving the current map markup out of SeatingPlan.
    - A click (or Enter/Space) on a table calls `onOpen`, but not when the pointer moved 4px or more (a drag).
    - Focus calls `onSelect`.
    - Dragging and arrow keys only happen when `editable` is set, using the existing logic.
    - `highlight` gets a strong ring and a pulse, using `motion-safe:animate-pulse`.
    - The map's inner box has `min-w-[560px]` inside an `overflow-x-auto` wrapper.
  - `TableDialog({ table: SeatTable | null, onClose(): void, children })`. When `table` is set, it opens with `showModal()` and closes on Esc, ✕ or a backdrop click (`e.target === dialog`). The heading is "Table {name}" or "Stage". Children go below.
  - `GuestSearch({ guests: SeatGuest[], tables: SeatTable[], onPick(guest: SeatGuest, table?: SeatTable): void, label?: string })` has a search input with the placeholder "Name or ticket number" and up to 8 result buttons, each "Name · ticket · Table X" or "Name · ticket · Not seated yet".
  - `SeatingView({ tables, guests: SeatGuest[] })` is view-only: `GuestSearch` above `FloorMap`.
    - Picking a seated guest highlights their table for 3 seconds and opens its `TableDialog`.
    - Clicking a table opens its dialog, listing the names at that table, each with its ticket number.
    - With no tables, it shows "No seating plan for this event yet."

- [ ] **Step 1: Build the four shared components.** Move the drawing and drag code out of `SeatingPlan.tsx` into `FloorMap` unchanged, including the `latest` ref pattern, which stays in SeatingPlan. Only the click/open rule above is new.
- [ ] **Step 2: Rework SeatingPlan.**
  - Clicking a table opens `TableDialog`. Its children are the former `TablePanel` content: name, seats, shape, Delete, Seated here with ✕, and Add guest. When the Add-guest search is empty, it lists up to 8 not-seated guests to add.
  - Remove the side panel.
  - Above the map, add a `GuestSearch` that highlights the guest's table and opens its dialog.
  - Keep the "Not seated yet" section beside or below the map. Each row gets a native `<select>` "Seat at…" listing the tables (not the stage) in place of "Seat here".
  - Deleting from the dialog closes it first, then confirms.
  - Make sure `confirmDialog` still works on top of an open `<dialog>`: it appears above and takes focus. If not, close the table dialog before confirming.
- [ ] **Step 3: Run** `npx tsc --noEmit`, `npx eslint` and `npx vitest run`. Expected: clean.
- [ ] **Step 4: Commit** with the message `feat(seating): table pop-up and guest search on the seating page`.

### Task 4: The Desk and "Find a table" on the scanner

**Files:**
- Modify: `src/app/admin/Desk.tsx`, `src/app/scan/Scanner.tsx`, `src/app/HelpButton.tsx`
- Create: `src/app/scan/FindTable.tsx`

**Interfaces:**
- Consumes: `SeatingView`, `seatingGuests`, `readSeating`, `saveSeating`, `GET /api/seating`.
- Produces:
  - **Desk.** It already gets `tables` and `tickets`. When `tables.length > 0`, add a section headed "Seating" below "Find a guest", rendering `<SeatingView tables={tables} guests={seatingGuests(tickets)} />`.
  - **`FindTable({ event, onClose })`** is a full-screen overlay (a native `<dialog>` with `showModal()`, full size on phones) with a header "Find a table" and a Close button.
    - On open it fetches `/api/seating?event=…`. On success it calls `saveSeating` and shows `SeatingView`.
    - On failure it shows `readSeating` data with a note "Saved copy, may be out of date", or with none: "Can't load the map. Check the connection and try again." plus a "Try again" button.
    - It shows "Loading…" while waiting.
  - **Scanner.** A "Find a table" button, secondary style, shown only when an event is picked, opens `FindTable` for the current event. It must not take the place of or crowd the scan controls. Put it near the other secondary controls.
  - **Help.** One line in the volunteer help, plus a line in the admin Seating entry about the pop-up and search. Follow the existing style.

- [ ] **Step 1: Desk section.**
- [ ] **Step 2: FindTable and the scanner button.**
- [ ] **Step 3: Help text.** If `HelpButton.test.ts` pins entries, update it.
- [ ] **Step 4: Run** `npx tsc --noEmit`, `npx eslint` and `npx vitest run`. Expected: clean.
- [ ] **Step 5: Commit** with the message `feat(seating): seating map and search on the desk and scanner`.

### Task 5: Rotate long tables

**Files:**
- Modify: `src/lib/types.ts`, `src/lib/seating.ts`, `src/lib/seating.test.ts`, `src/app/actions.ts` (field pick), `src/app/seating/FloorMap.tsx`, `src/app/admin/seating/SeatingPlan.tsx` (the dialog's controls)

**Interfaces:**
- Produces:
  - `SeatTable.angle?: 0 | 45 | 90 | 135`.
  - `tablesProblem` returns the RELOAD message ('Something went wrong with the tables. Reload the page and try again.') when `angle` is present and isn't one of 0, 45, 90 or 135, or is set on a table that isn't long.
  - `cleanTables` drops `angle` on round tables and the stage, and drops it when it is 0.
  - `saveTablesAction` also keeps `angle` among the fields it passes on.
  - `nextAngle(a?: number): 0 | 45 | 90 | 135` returns `((a ?? 0) + 45) % 180`.
  - FloorMap: a long table's shape box gets `style={{ rotate: `${angle}deg` }}`, with the name and count inside an element that keeps them upright, rotated back by the same angle. It's drawn the same in view-only mode.
  - Seating dialog: for a long table, a "Rotate" button next to the Round/Long toggle calls `change(id, { angle: nextAngle(t.angle) })`. Switching a table to Round clears its angle.

- [ ] **Step 1: Write the failing tests** in `seating.test.ts`:
  - `nextAngle(undefined)` is `45`, `nextAngle(45)` is `90`, and `nextAngle(135)` is `0`.
  - `tablesProblem` refuses a long table with `angle: 30`, and a round table with `angle: 45`. It accepts a long table with `angle: 90`.
  - `cleanTables` drops angle 0 and drops an angle on a round table.
  - If `actions.test.ts` covers the field pick, add `angle` there too.
- [ ] **Step 2: Run the tests and check they fail.** `npx vitest run src/lib/seating.test.ts` should FAIL.
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run** `npx vitest run`, `npx tsc --noEmit` and `npx eslint`. Expected: clean.
- [ ] **Step 5: Commit** with the message `feat(seating): rotate long tables`.

### Task 6 (replaces doing Task 5 alone): Names-only pop-up, restructured side panel, and rotating long tables

Do Task 5 (rotation) in full, as written above, together with this change, since both touch `SeatingPlan.tsx` and `FloorMap.tsx`.

**Files:**
- Modify: `src/app/admin/seating/SeatingPlan.tsx`, plus Task 5's files
- Read the design addendum "names-only pop-up and a restructured side panel" in the spec for the exact panel structure and copy.

- [ ] **Step 1:** Task 5, Steps 1–2 (rotation tests, red).
- [ ] **Step 2:** Implement rotation (Task 5, Step 3). The Rotate button lives in the side panel's Table settings.
- [ ] **Step 3:** On the Seating page, the pop-up's children become the names-only list. Reuse what `SeatingView`'s pop-up shows; extract a small `TableGuests` list if that avoids duplicating it.
- [ ] **Step 4:** Rebuild the side panel in the addendum's order, using the app's existing tokens and button styles (frontend-design: clear hierarchy, small uppercase section labels, generous spacing, 40px touch targets). Sticky on `lg`.
- [ ] **Step 5:** Run `npx.cmd vitest run`, `npx.cmd tsc --noEmit` and `npx.cmd eslint` (PowerShell). Expected: clean.
- [ ] **Step 6:** Commit with the message `feat(seating): names-only pop-up, clearer side panel, rotate long tables`.
