# Desk and Seating Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the Desk as a dashboard (number tiles including the two table tiles, one large search, the picked guest as a card) and the Seating page as three columns (Not seated | map | open table), as in the picked mockups.

**Architecture:**
- Table counting is one pure module function in `src/lib/seating.ts`, tested.
- **Desk:** `Desk.tsx` owns the tiles and the page layout. `GuestList.tsx` gains a picked guest, shown by a new `GuestCard.tsx` that shares the row's menu and edit form.
- **Seating:** `SeatingPlan.tsx` is re-laid out into three columns and draws its own header, since the seated count is live client state. `FloorMap` gains an optional drop target.
- No data, API or schema changes.

**Tech Stack:** Next.js 16, React 19, Tailwind 4 (tokens in `src/app/globals.css`), TypeScript, Vitest (node env, no DOM).

**Spec:** `docs/superpowers/specs/2026-12-08-desk-seating-redesign-design.md`
**Mockups:** https://claude.ai/artifact/45cTt4BoNpXpMVBndqZdYG (artboards "Desk B … (picked)" and "Seating B … (picked)")

## Global Constraints

- Copy, exactly:
  - Desk tiles: "Arrived" with "{n} of {total} People", "Not Arrived", one tile per ticket type ("{here} / {total}"), "Tables".
  - Table tiles: "{n} tables empty" with "None of their guests has arrived yet"; "{n} tables with free seats" with "{seats} seats free right now, for walk-ins".
  - Search heading: "Find a guest". Seating: "Not seated".
- Desk header order: Share scanner, Download list, then the event picker.
- **Counted from who has arrived tonight:**
  - empty = no checked-in guest at the table (no guests seated counts too);
  - free = `max(0, seats − checked-in guests there)`;
  - the stage never counts.
- Check in is never hidden behind a menu. Edit, Undo check-in and Remove name all stay.
- Keep both Seating searches: "Add guest" in the open table (it also moves guests seated elsewhere) and the map's "where does X sit?" `GuestSearch`.
- Tokens only (`bg-primary`, `bg-surface`, `bg-note`/`text-note-ink`, `bg-accent`/`text-accent-ink`, `border-line`, `text-muted`). No new dependencies. Light and dark both work.
- Run `tsc`, lint and `vitest` from **PowerShell**.

## Review Focus

1. **Event with no tables:** no table tiles, no Room map, no mini map on the card. On Seating, Seat buttons are disabled with the hint to open a table first.
2. **Closed event (`readOnly`):** the card shows no Check in button and no ⋯ menu, matching the rows.
3. **A ticket with no name:** the card and its button say "Check in 207" (the ticket number), never "Check in " with nothing after it.
4. **Over-full table** (more arrived, or seated, than seats): 0 free and not in the free list. Amber on the Seating map and in the panel count.
5. **The picked guest changes under you:** after a refresh (someone checks them in at the door), the card shows them as arrived. If the ticket is gone, the card closes.

Items 3 and 4 have unit tests in Task 1. Items 1, 2 and 5 are browser checks in Task 6.

---

### Task 1: Count tables tonight

**Files:**
- Modify: `src/lib/seating.ts`, `src/lib/display.ts`
- Test: `src/lib/seating.test.ts`, `src/lib/display.test.ts`

**Interfaces:**
- Produces: `arrivedByTable(tables: SeatTable[], tickets: Pick<Ticket, 'tableId' | 'checkedInAt'>[]): Map<string, number>`. Keys are real (non-stage) table ids that have at least one checked-in guest.
- Produces: `tablesTonight(tables, tickets): { count: number; empty: SeatTable[]; free: { table: SeatTable; free: number }[]; freeSeats: number }`.
  - `count` = non-stage tables.
  - `empty` and `free` are sorted by table name with `localeCompare(…, undefined, { numeric: true })`.
  - `free` lists only tables with free > 0.
- Produces: `checkInLabel(t: { ticket: string; name: string }): string` in `display.ts`. It returns "Check in Daniel" (first word of the trimmed name), or "Check in 207" when there's no name.

- [ ] **Step 1: Write the failing tests** (`seating.test.ts`, using the file's `t()` helper):

```ts
test('tablesTonight counts from who has arrived; the stage never counts', () => {
  const tables = [t('t1', '1', { seats: 4 }), t('t2', '2', { seats: 2 }), t('t3', '10', { seats: 3 }), t('t9', 'Stage', { shape: 'stage', seats: 0 })]
  const k = (tableId: string, checkedInAt = '') => ({ tableId, checkedInAt })
  const tickets = [k('t1', 'x'), k('t1'), k('t2', 'x'), k('t2', 'x'), k('t2', 'x'), k('t9', 'x'), k('', 'x')]
  expect(arrivedByTable(tables, tickets)).toEqual(new Map([['t1', 1], ['t2', 3]]))
  const r = tablesTonight(tables, tickets)
  expect(r.count).toBe(3)
  expect(r.empty.map((x) => x.name)).toEqual(['10'])           // t3: nobody seated, still empty
  expect(r.free.map((f) => [f.table.name, f.free])).toEqual([['1', 3], ['10', 3]]) // t2 over-full: 0, left out
  expect(r.freeSeats).toBe(6)
})
```

  And in `display.test.ts`:

```ts
test('checkInLabel uses the first name, else the ticket', () => {
  expect(checkInLabel({ ticket: '042', name: '  Daniel Mensah ' })).toBe('Check in Daniel')
  expect(checkInLabel({ ticket: '207', name: ' ' })).toBe('Check in 207')
})
```

- [ ] **Step 2: Run them (PowerShell):** `npx vitest run src/lib/seating.test.ts src/lib/display.test.ts`. Expected: FAIL, because the functions don't exist yet.
- [ ] **Step 3: Implement** the three functions with the signatures above. Seated guests whose table is gone are ignored, the same as `seatedCounts`.
- [ ] **Step 4: Run the tests again.** Expected: PASS, and `npm test` passes in full.
- [ ] **Step 5: Commit:** `git commit -m "feat(desk): count empty tables and free seats from who has arrived"`

---

### Task 2: Desk tiles and header

**Files:**
- Modify: `src/app/admin/page.tsx` (header buttons, about lines 39-50)
- Modify: `src/app/admin/Desk.tsx` (`Arrivals`, about lines 240-287, plus its call at line 123)

**Interfaces:**
- Consumes: `tablesTonight` from Task 1, and the existing `showTable(id)` in `Desk.tsx`.

- [ ] **Step 1: Header.** In `page.tsx`, move `<EventPicker …/>` after the Download list link.
- [ ] **Step 2: Tiles.** Rewrite `Arrivals` as a grid: `grid grid-cols-2 gap-3 lg:grid-cols-6`.
  - **Arrived:** `col-span-2`, `bg-primary text-primary-ink`, with the big number in `text-accent`, "of {total} People", and the progress bar (track `bg-primary-hover`, fill `bg-accent`; keep `role="progressbar"`).
  - **Not Arrived**, then the per-category tiles, then **Tables** (`count`, only when it's above 0). These are white tiles: `bg-surface border-line`.
  - The grid wraps when there are more ticket types.
  - Keep the "Last update failed…" line.
- [ ] **Step 3: Table tiles.** Add these when `count > 0`. Pass `tables`, `tickets` and `onTable={showTable}` into `Arrivals`.
  - Two `<button aria-expanded>` tiles, each `col-span-2 lg:col-span-3`:
    - empty: `bg-note text-note-ink`, number and "tables empty";
    - free: `bg-surface`, the number in `text-ok-text`, and "tables with free seats".
  - Each toggles its own list of `<button>` chips underneath, spanning the same columns: "Table {name}" for empty tables, "Table {name}: {free} free" for the other list. A chip calls `onTable(table.id)`.
  - At most one list is open at a time, in local `useState<'empty' | 'free' | null>`.
- [ ] **Step 4: Verify (PowerShell):** `npx tsc --noEmit`, `npm run lint` and `npm test` all pass.
- [ ] **Step 5: Commit:** `git commit -m "feat(desk): dashboard tiles with empty tables and free seats"`

---

### Task 3: Find a guest, with the picked guest as a card

**Files:**
- Create: `src/app/admin/GuestCard.tsx`
- Modify: `src/app/admin/GuestList.tsx`

**Interfaces:**
- Consumes: `checkInLabel` and `arrivedByTable` (Task 1), `FloorMap` (`src/app/seating/FloorMap.tsx`, read-only use: no `editable`).
- Produces, exported from `GuestList.tsx` for the card:
  - `useGuestAction(event: string)` → `{ act, pending, error }`. This is the existing `act` from `Guest`, moved out.
  - `GuestMenu({ event, t, label, onEdit, act })`: the ⋯ button and popover, with Edit, Undo check-in and Remove name. Moved out of `Guest` unchanged.
  - `EditGuest({ event, t, act, pending, error, onDone })`: the existing edit form.
- Produces: `export default function GuestCard({ event, t, tables, tickets, readOnly, onClose }: { event: string; t: Ticket; tables: SeatTable[]; tickets: Ticket[]; readOnly: boolean; onClose: () => void })`.

- [ ] **Step 1: Extract the shared pieces.** Move `useGuestAction`, `GuestMenu` and `EditGuest` out of `Guest` with no change in behaviour, and have `Guest` use them. Run `npx tsc --noEmit`. Expected: passes.
- [ ] **Step 2: Heading and search.** Rename the heading to "Find a guest" (`text-xl`). Make the search box larger: `h-14`, `text-lg`, `border-2 border-primary`, with a focus ring in `ring-accent`. Keep the filters, the paging and the "No guests match" message.
- [ ] **Step 3: Picking a guest.**
  - `GuestList` holds `picked: string | null` (a ticket number).
  - Each row's name area becomes a `<button>` that sets it, with `aria-label="Open {label}"`. The row's Check in button and ⋯ menu stay.
  - The picked row gets `border-2 border-primary`.
  - Look the picked ticket up in the current `tickets` on every render. If it's missing, render no card (Review Focus 5).
- [ ] **Step 4: Layout.** From `lg`, the list and the card sit side by side (`lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] gap-5`). Below `lg`, the card goes under the list.
- [ ] **Step 5: `GuestCard`** (`bg-primary text-primary-ink rounded-2xl p-6`, `aria-labelledby` its name heading):
  - "Ticket {ticket}, {category}" (category only when the event has categories), the name (`text-3xl font-extrabold`, or "No name yet"), and the group line when the group has more than one.
  - `GuestMenu` at the top right, unless `readOnly`. Edit swaps the card body for `EditGuest`.
  - **Seated at a table and the event has tables:** a box with a read-only `FloorMap` (`selected` = the guest's table, `counts` = `arrivedByTable(…)`, `onOpen`/`onSelect` do nothing). Next to it: "Sit at", "Table {name}" (`text-4xl text-accent`), and "{arrived} of {seats} seats taken tonight, {free} free".
  - **Not arrived and not `readOnly`:** a full-width `h-14 bg-accent text-accent-ink` button reading `checkInLabel(t)` that runs `manualCheckInAction`. Arrived: "Arrived {time}, checked in by {who}" instead.
  - A close button (`aria-label="Close"`) that calls `onClose`.
- [ ] **Step 6: Verify (PowerShell):** `npx tsc --noEmit`, `npm run lint` and `npm test` all pass.
- [ ] **Step 7: Commit:** `git commit -m "feat(desk): one big search, the picked guest as a card with their table"`

---

### Task 4: Desk layout order

**Files:**
- Modify: `src/app/admin/Desk.tsx:124-235`

- [ ] **Step 1: The new order, top to bottom:**
  1. tiles (Task 2);
  2. `GuestList` (full width now);
  3. the Room map `<details>` (unchanged, still opened by `showTable`);
  4. a row of Live activity (`flex-[2_1_400px]`) and Check-ins by person (`flex-[1_1_260px]`), each card unchanged.
  - Remove the `max-sm:contents` and `max-sm:order-last` tricks that are no longer needed. Phone order: tiles, search, card, Room map, Live activity, Check-ins by person.
- [ ] **Step 2: Verify** with `tsc`, lint and `npm test`, then **commit:** `git commit -m "feat(desk): activity and check-ins side by side under the guests"`

---

### Task 5: Seating in three columns

**Files:**
- Modify: `src/app/admin/seating/page.tsx`, `src/app/admin/seating/SeatingPlan.tsx`
- Modify: `src/app/seating/FloorMap.tsx` (the table button around line 46; the over-full class around line 116)

**Interfaces:**
- Produces: `FloorMap` gets an optional `onDropGuest?: (ticket: string, tableId: string) => void`. When it's given, each non-stage table button takes `onDragOver` (`preventDefault`) and `onDrop`, which reads `e.dataTransfer.getData('text/plain')` as the ticket.
- Produces: `SeatingPlan` gets a new prop `picker: React.ReactNode`. `page.tsx` passes `<EventPicker …/>` and no longer draws its own header.

- [ ] **Step 1: Header inside `SeatingPlan`:**
  - the `<h1>` "Seating", the event name, a seated bar ("{seatedTotal} of {guests.length} seated", and "{n} to go" in `text-note-ink` when n > 0; `role="progressbar"`), then `picker`;
  - remove the "{seatedTotal} of {guests.length} seated" line from the map toolbar and from the no-table panel.
- [ ] **Step 2: Grid.** `grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)_20rem] items-start`. Below `lg`, the order is map, open table, Not seated: use `order-*` on the Not seated column.
- [ ] **Step 3: Not seated (left):**
  - heading "Not seated" with the count, and the search, as today;
  - each row's "Seat at…" `Select` is replaced by a **Seat** button (`aria-label="Seat {name} ({ticket}) at Table {chosen.name}"`) that calls `seatAt(g.ticket, chosen.id)`. It's disabled when no table is open, or the stage is open;
  - with no table open, one hint line: "Open a table on the map, then click Seat. Or drag a name onto a table.";
  - rows are `draggable` and set `text/plain` to the ticket;
  - remove the `Select` import if nothing else uses it.
- [ ] **Step 4: Map (middle):**
  - the `+ Round` / `+ Long` / `+ Stage` buttons become a floating toolbar (`absolute left-3 top-3 z-10`, surface, border, shadow) inside a `relative` wrapper around `FloorMap`;
  - keep `GuestSearch` above the map, and the hint text under it;
  - pass `onDropGuest={seatAt}`;
  - in `FloorMap`, change the over-full colour from `text-bad-text` to `text-note-ink` on a `bg-note` badge.
- [ ] **Step 5: Open table (right):**
  - keep `TablePanel`'s guests, **Add guest**, settings and Delete;
  - under the heading, add a row of seat dots (`aria-hidden`): one per seat up to 50, `bg-primary` for seated and `bg-soft` for empty;
  - after the guest list, add "Empty seat" lines (muted) for free seats, up to 10, then "+{n} more empty seats";
  - the count turns `text-note-ink` when over-full, instead of `text-bad-text`;
  - with no table open, show "Click a table on the map to see who sits there."
- [ ] **Step 6: Verify (PowerShell):** `npx tsc --noEmit`, `npm run lint` and `npm test` all pass.
- [ ] **Step 7: Commit:** `git commit -m "feat(seating): three columns, Seat to the open table, drag names onto tables"`

---

### Task 6: Browser check

This needs a signed-in admin session. Ask the user how to sign in before starting (still open from the sidebar check). Use `webapp-testing` and the Playwright tools, with screenshots.

- [ ] **Desk, 1280px and 390px, light and dark:**
  - the tiles and their numbers match the guest list;
  - the empty and free lists open, and a chip lights its table on the Room map;
  - search, then pick a guest: the card shows their table and the right "taken tonight" numbers;
  - Check in from the card updates the tiles after the refresh.
- [ ] **Seating at 1280px:**
  - the map is still wide enough to drag a table;
  - Seat seats a guest at the open table;
  - dragging a name onto a table seats them;
  - Add guest moves a guest seated elsewhere;
  - an over-full table shows amber.
- [ ] **Review Focus 1, 2 and 5:** an event with no tables, a closed event, and a guest checked in at the door while their card is open.
- [ ] **Finish:** `superpowers:verification-before-completion`, then a whole-branch review with the `code-reviewer` skill.
