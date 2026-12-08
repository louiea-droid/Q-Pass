# Desk Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restructure the admin Desk into layout A: arrival tiles with one count, one guest search that also finds tables, a ⋯ menu per row, Live activity that shows all 12 entries, and the room map on demand.

**Architecture:** UI-only changes to `Desk.tsx` and `GuestList.tsx`, with one small pure helper in `src/lib/seating.ts` for table search. `SeatingView` gains two optional props, so the Desk can hide its second search box and light up a table from a guest row. No data, API, or schema changes.

**Tech Stack:** Next.js 16, React 19, Tailwind 4, Vitest. Run tests, tsc and lint from PowerShell with `npx.cmd`.

**Spec:** `docs/superpowers/specs/2026-12-07-desk-redesign-design.md`

## Global Constraints

- No change to data, the database, APIs, check-in, QR codes, or the scanner. No change to the Tickets page.
- One arrivals count: Arrived = `checkedIn` of `total` tickets. There's no "checked in without a name" number anywhere on the Desk.
- Check in stays a visible button. Edit, Undo check-in and Remove go in a ⋯ menu. No action is lost.
- Keep the app's current look: existing tokens (`bg-surface`, `border-line`, `text-muted`, `bg-primary`, and so on), font, light and dark mode.
- Copy is plain sentence case. Section names are "Guests", "Live activity", "Check-ins by person" and "Room map".
- Phone order: tiles, Guests, Live activity, Check-ins by person.

## Review Focus

1. A table named like a word ("VIP") or a number ("13"): `13`, `table 13`, `Table VIP` and `vip` all find its guests. The tests are in Task 1.
2. A guest with no table, or a table id that no longer exists: no Table tag button and no crash. This is covered by `tableName` returning `''` (Task 2 keeps the tag conditional).
3. A closed event (read-only): no ⋯ menu and no Check in. The `!readOnly` rule is kept in Task 2, and the browser check in Task 3 covers it.
4. An event with no ticket types: the tiles show only Arrived and Not here yet (Task 3).
5. An event with no tables: no Room map section, and no Table tag buttons, since there are no tables (Task 3).

---

### Task 1: Table search in the guest list

**Files:**
- Modify: `src/lib/seating.ts` (add the helper)
- Modify: `src/lib/seating.test.ts`
- Modify: `src/app/admin/GuestList.tsx:30-57` (filter and placeholder)

**Interfaces:**
- Produces: `matchesTable(tableName: string, query: string): boolean` in `src/lib/seating.ts`.

- [ ] **Step 1: Write the failing test** in `src/lib/seating.test.ts`

```ts
test('matchesTable finds a table by its name, with or without "table"', () => {
  expect(matchesTable('13', '13')).toBe(true)
  expect(matchesTable('13', ' Table 13 ')).toBe(true)
  expect(matchesTable('VIP', 'vip')).toBe(true)
  expect(matchesTable('VIP', 'table vip')).toBe(true)
  expect(matchesTable('13', '1')).toBe(false) // whole name only, so "1" doesn't list table 13
  expect(matchesTable('', '13')).toBe(false) // not seated
  expect(matchesTable('13', '')).toBe(false)
})
```

- [ ] **Step 2: Run it and check that it fails.** Run `npx.cmd vitest run src/lib/seating.test.ts`. Expected: FAIL, `matchesTable` is not exported.
- [ ] **Step 3: Implement `matchesTable`.** Trim and lowercase the query, then drop a leading `table` and its whitespace. It's true only when the result equals the lowercased table name, and both are non-empty.
- [ ] **Step 4: Use it in `GuestList`.** A ticket matches when `matchTicket(t, query, filter) || (filter passes && matchesTable(tableName(tables, t.tableId), query))`. Keep the filter rule: run `matchTicket(t, '', filter)` for the filter part. Change the placeholder and the sr-only label to "Name, ticket number or table".
- [ ] **Step 5: Run the tests.** Run `npx.cmd vitest run`. Expected: all pass.
- [ ] **Step 6: Commit.** Message: `feat(desk): the guest search finds tables too`

### Task 2: Guest rows: ⋯ menu and Table tag button

**Files:**
- Modify: `src/app/admin/GuestList.tsx` (the `Guest` row, and a new `onTable` prop)

**Interfaces:**
- Produces: `GuestList` prop `onTable?: (tableId: string) => void`. The Table tag is a `<button>` only when `onTable` is given and the guest has a table name. Otherwise it stays a plain tag.

- [ ] **Step 1: Turn the row actions into a ⋯ menu.** Follow the popover pattern in `src/app/admin/events/EventForm.tsx:345-420`:
  - a `popover="auto"` `role="menu"`, placed under its ⋯ button with the same `placeMenu` logic;
  - an id from `useId()`;
  - `aria-label={\`More for ${label}\`}` on the ⋯ button.

  Menu items:
  - **Edit**, always;
  - **Undo check-in** when the guest has checked in, in red;
  - **Remove** when the guest has a name and hasn't checked in, in red.

  Each item hides the popover, then runs the existing handler unchanged (the same confirm dialogs and toasts). **Check in** stays a visible button when the guest hasn't checked in. On a closed event (`readOnly`) there's no menu and no Check in, as today.
- [ ] **Step 2: Make the Table tag a button.** With `onTable`, the tag is `<button type="button" onClick={() => onTable(t.tableId)} aria-label={\`Show table ${table} on the room map\`}>Table {table}</button>`. It looks the same as the tag, plus a hover state.
- [ ] **Step 3: Rename the section heading** from "Find a guest" to "Guests". Keep `id="find"`.
- [ ] **Step 4: Check.** Run `npx.cmd tsc --noEmit` and `npx.cmd eslint src/app/admin`. Expected: 0 errors.
- [ ] **Step 5: Commit.** Message: `feat(desk): row actions in a ⋯ menu; table tag opens the map`

### Task 3: Desk layout: tiles, Live activity, Room map

**Files:**
- Modify: `src/app/admin/Desk.tsx`
- Modify: `src/app/seating/SeatingView.tsx` (two optional props)
- Modify: `src/app/HelpButton.tsx:105,126` (help copy)

**Interfaces:**
- Consumes: `GuestList`'s `onTable` from Task 2.
- Produces: `SeatingView` props `search?: boolean` (default `true`; `false` hides its GuestSearch) and `lit?: string | null` (when set, the FloorMap highlight is `lit ?? highlight`).

- [ ] **Step 1: Replace `Arrivals` with a tiles row.** Use `stats.total` and `stats.checkedIn` only. Drop the named, walk-in and "altogether" lines.
  - **Arrived:** `{checkedIn} of {total} tickets`, with the existing progress bar, `aria-valuenow` the percentage. It's the widest tile.
  - **Not here yet:** `total - checkedIn`.
  - **One tile per `perCategory` entry:** `{here} / {total}` under its name.
  - On a phone, Arrived spans the full width and the other tiles share the row below; from `sm` up, they're all in one row.
  - Keep the "Last update failed. Showing the latest numbers we have." line.
  - Narrow `Stats` and the `arrivalCounts` use to what's read. `arrivalCounts` stays in `display.ts`, because EventReport uses it.
- [ ] **Step 2: Rename and tighten the log.** "Action log" becomes "Live activity". Each entry is one compact row: a dot, then the name or ticket with its result text after it on the same line, truncating; the time and "by {staff}" on the right in `text-[13px]`. All 12 should show without inner scrolling at 1366×900. Keep the scroll region as a fallback for phones, but let it grow to fit 12 rows (drop the fixed `h-80`, cap with `max-h`).
- [ ] **Step 3: Room map on demand.** Replace the Seating section with a "Room map" section shown only when `tables.length > 0`, directly under the Guests card in the left column. It's a native `<details>` with a `<summary>` heading, closed by default, and holds `<SeatingView tables={tables} guests={seatingGuests(tickets)} search={false} lit={lit} />`.
  - Desk passes `onTable` to GuestList. On a tag click, it opens the `<details>`, sets `lit` to that id for 3 seconds (clear a pending timer first), and scrolls the map into view (smooth unless reduced motion).
- [ ] **Step 4: Update the help copy.**
  - Line 105 becomes: "The Desk and the scanner show each guest's table. On the Desk, tap a guest's Table tag to see it on the room map, or search a table number to list who sits there."
  - Line 126 becomes: "Let someone in by mistake? Open ⋯ next to their name and choose Undo check-in."
- [ ] **Step 5: Run the code checks.** Run `npx.cmd tsc --noEmit`, `npx.cmd eslint src/app` and `npx.cmd vitest run`. Expected: 0 errors, all tests pass.
- [ ] **Step 6: Check it in the browser.** On "TAC THANKSGIVING TEST", view only, at 1366×900 and 390×844, in dark and light mode.
  - The tiles read `11 of 80 tickets`, `69`, `ADU LTS 6 / 50`, `KIDS 5 / 30`.
  - Searching `13` lists the guests at table 13.
  - Tapping a Table tag opens the map with that table lit.
  - The ⋯ menu opens and closes with Esc.
  - All 12 log entries show on a laptop.
  - On a phone, the sections come in the right order.
  - Then check the read-only view on a closed event, if one exists; otherwise skip that and say so.
- [ ] **Step 7: Commit.** Message: `feat(desk): tiles with one arrivals count, Live activity, room map on demand`
