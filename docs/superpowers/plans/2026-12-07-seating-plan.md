# Seating Plan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A floor plan for each event where admins place tables and seat guests. The scanner, the Desk and the Tickets page then show each guest's table.

**Architecture:** An event stores its tables as a `tables` jsonb list, positioned in fractions of the plan. Each ticket stores its table's id in `table_id`. Pure helpers live in `src/lib/seating.ts`. The store adds `setTables` (one SQL function that also unseats guests of deleted tables) and `seatGuest`. `check_in` returns the table name. A new `/admin/seating` page draws the plan with plain pointer events.

**Tech Stack:** Next.js 16 (read `node_modules/next/dist/docs/` before writing page code), React 19, Tailwind 4, Supabase REST via `sb()` in `src/lib/store-supabase.ts`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-seating-plan-design.md`

## Global Constraints

- No new dependencies. Dragging uses pointer events.
- Schema changes go only in `supabase/schema.sql`, and must be safe to run again (`if not exists`, `create or replace`). The user runs the file in the Supabase SQL Editor. Never touch live data.
- New SQL functions: `security definer set search_path = public`, `revoke all … from public, anon, authenticated`, `grant execute … to service_role`, the same as `set_columns`.
- Seating changes are allowed on **closed** events. Don't call `requireOpenEvent` in seating actions. The guest upload still requires an open event, as it does today.
- Table ids: `t1`, `t2`…, never reused. Table names are unique, ignoring case and all spaces. The Stage (`shape: 'stage'`) has no seats and never takes guests.
- Overfull tables are allowed. Show `11/10` in the warning colour, don't block.
- Run `npx vitest run`, `npx tsc --noEmit` and `npx eslint` from **PowerShell**. Under Git Bash, vitest falsely reports "no tests".
- On-screen wording is plain and short, like the existing app (use the `humanizer` skill on new copy).

## Review Focus

1. **Deleting a table that has guests:** they go back to Not seated yet, in the same database call. Test in Task 2 (`set_tables` unseats removed ids).
2. **An upload row with a Table name that matches no table:** that guest's other cells still save. The unknown name appears in the import summary, and no table is created. Test in Task 3.
3. **An upload row with a blank Table cell:** the guest keeps their current seat. Test in Task 3.
4. **An event with its own column named exactly "Table":** the upload's Table header seats guests and doesn't fill that column. The upload screen warns about it. Test in Task 3.
5. **Freeing a ticket** ("Remove" on Tickets or Desk, `clearExtra`) also clears its table, so the next guest given that ticket doesn't inherit a seat. Test in Task 2.

---

### Task 1: Types, seating helpers, reserved "Table" column name

**Files:**
- Modify: `src/lib/types.ts`, `src/lib/columns.ts` (TAKEN), `src/lib/columns.test.ts`
- Create: `src/lib/seating.ts`, `src/lib/seating.test.ts`

**Interfaces:**
- Produces (types.ts):
  - `export type SeatTable = { id: string; name: string; shape: 'round' | 'long' | 'stage'; seats: number; x: number; y: number }`. `x` and `y` are 0–1 fractions of the plan's width and height (the table's centre). A stage has `name: 'Stage'` and `seats: 0`.
  - `EventInfo.tables: SeatTable[]`
  - `Ticket.tableId: string` (`''` when not seated)
  - `ScanOutcome.table?: string` (the table's name)
- Produces (seating.ts):
  - `MAX_TABLES = 200`, `MAX_SEATS = 50`
  - `nextTableId(tables: Pick<SeatTable,'id'>[]): string`, made the same way as `nextColumnId`
  - `tableKey(name: string): string`, which is lowercase with all whitespace removed
  - `tablesProblem(tables: SeatTable[]): string | null`, the first problem in words for the admin
  - `cleanTables(tables: SeatTable[]): SeatTable[]`, which trims names and clamps x and y to 0–1
  - `findTable(tables: SeatTable[], name: string): SeatTable | undefined`, matching by `tableKey` and never returning the stage
  - `tableName(tables: SeatTable[], id: string): string`, which gives `''` for an unknown or empty id
  - `seatedCounts(tickets: Pick<Ticket,'tableId'>[]): Map<string, number>`

- [ ] **Step 1: Write the failing tests** in `src/lib/seating.test.ts`:

```ts
const t = (id: string, name: string, extra: Partial<SeatTable> = {}): SeatTable =>
  ({ id, name, shape: 'round', seats: 10, x: 0.5, y: 0.5, ...extra })

test('nextTableId counts up from the highest id', () => {
  expect(nextTableId([])).toBe('t1')
  expect(nextTableId([t('t1', '1'), t('t7', 'VIP')])).toBe('t8')
})
test('tableKey ignores case and spaces', () => expect(tableKey(' VIP  1 ')).toBe(tableKey('vip1')))
test('tablesProblem', () => {
  expect(tablesProblem([t('t1', '1'), t('t2', ' 1 ')])).toBe('Two tables are both called 1.')
  expect(tablesProblem([t('t1', 'VIP 1'), t('t2', 'vip1')])).toBe('Two tables are both called vip1.')
  expect(tablesProblem([t('t1', '')])).toBe('Every table needs a name.')
  expect(tablesProblem([t('t1', 'x'.repeat(31))])).toBe('Keep table names to 30 characters.')
  expect(tablesProblem([t('t1', '1', { seats: 0 })])).toBe('A table has 1 to 50 seats.')
  expect(tablesProblem([t('t1', '1', { seats: 51 })])).toBe('A table has 1 to 50 seats.')
  expect(tablesProblem([t('x1', '1')])).toBe('Something went wrong with the tables. Reload the page and try again.')
  expect(tablesProblem([t('t1', '1'), t('t1', '2')])).toBe('Something went wrong with the tables. Reload the page and try again.')
  expect(tablesProblem([t('t1', '1', { shape: 'oval' as never })])).toBe('Something went wrong with the tables. Reload the page and try again.')
  expect(tablesProblem([t('t1', 'Stage', { shape: 'stage', seats: 0 }), t('t2', '1')])).toBeNull()
  expect(tablesProblem(Array.from({ length: 201 }, (_, i) => t(`t${i + 1}`, String(i))))).toBe('Up to 200 tables.')
})
test('cleanTables trims names and keeps positions on the plan', () =>
  expect(cleanTables([t('t1', ' 4 ', { x: -0.2, y: 1.4 })])).toEqual([t('t1', '4', { x: 0, y: 1 })]))
test('findTable matches by name, never the stage', () => {
  const list = [t('t1', 'Stage', { shape: 'stage', seats: 0 }), t('t2', 'Table 4')]
  expect(findTable(list, 'table4')?.id).toBe('t2')
  expect(findTable(list, 'stage')).toBeUndefined()
})
test('tableName and seatedCounts', () => {
  expect(tableName([t('t2', '4')], 't2')).toBe('4')
  expect(tableName([t('t2', '4')], 't9')).toBe('')
  expect(seatedCounts([{ tableId: 't1' }, { tableId: 't1' }, { tableId: '' }])).toEqual(new Map([['t1', 2]]))
})
```

In `columns.test.ts` add: `expect(columnsProblem([col('c1', 'table')])).toBe('Table is already a column.')`. The existing `'Table no.'` assertion must still pass.

- [ ] **Step 2: Run the tests and check they fail.** `npx vitest run src/lib/seating.test.ts src/lib/columns.test.ts` should FAIL, because the module isn't there yet and Table isn't reserved.
- [ ] **Step 3: Implement it.** Write `seating.ts`, add `table: 'Table'` to `TAKEN` in `columns.ts`, and add the new type fields. Check order in `tablesProblem`: count, then ids/shape (the "Something went wrong" message), then each table's name, length, seats, then duplicates. A stage skips the name/seats checks and its key never counts as a duplicate. Then fix type errors where `EventInfo` and `Ticket` literals are built: `toEvent`, `toTicket` and the placeholder event in `checkIn` in `store-supabase.ts`, plus test fixtures. Use `tables: []` and `tableId: ''`.
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`. Expected: all PASS, no type errors.
- [ ] **Step 5: Commit** with the message `feat(seating): table types and helpers`.

### Task 2: Database and store

**Files:**
- Modify: `supabase/schema.sql` (append a "Seating" section at the end), `src/lib/store-supabase.ts`, `src/lib/store.ts` (re-export), `src/lib/store-supabase.test.ts`

**Interfaces:**
- Consumes: `SeatTable`, `tablesProblem`, `cleanTables` (Task 1).
- Produces:
  - `setTables(event: string, tables: SeatTable[]): Promise<void>` validates (throwing the `tablesProblem` text), then calls `rpc/set_tables` with `{ p_event, p_tables: cleanTables(tables) }`.
  - `seatGuest(event: string, ticket: string, tableId: string): Promise<void>`. With a non-empty `tableId`, it throws `'That table is gone. Reload the page.'` unless the event has that table and it isn't the stage. Then it PATCHes `tickets.table_id`. It throws `'Ticket not found'` when no row changes.
  - `TicketPatch` gains `tableId?: string`. `updateTicket` writes it as `table_id`, and `clearExtra` now also sets `table_id: ''`.
  - `toEvent` reads `tables` (array, else `[]`). `toTicket` reads `table_id` into `tableId` (else `''`).
  - `checkIn` sets `outcome.table = String(data.table_name)` when `data.table_name` is a non-empty string.

- [ ] **Step 1: Write the SQL** (safe to rerun):
  - `alter table events add column if not exists tables jsonb not null default '[]';`
  - `alter table tickets add column if not exists table_id text not null default '';`
  - `set_tables(p_event text, p_tables jsonb) returns void` has the same shape as `set_columns`. It locks the event row, collects the ids in the old `tables` that are missing from `p_tables`, updates `events.tables`, then runs `update tickets set table_id = '' where event = p_event and table_id = any(gone)`. Add a revoke/grant pair.
  - In `check_in`, add one key to the returned `jsonb_build_object`: `'table_name', coalesce((select t->>'name' from events e, jsonb_array_elements(e.tables) t where e.name = p_event and t->>'id' = before.table_id and before.table_id <> ''), '')`. Comment it in the file's style.
- [ ] **Step 2: Write the failing tests** in `store-supabase.test.ts`, in a `describe('seating')`, using the file's fake PostgREST (`rpc`, `eventsRows`, `tickets`, `reqs`):
  - `setTables sends cleaned tables to set_tables`: `rpc.set_tables` records its body, and the test expects `p_tables[0].name` to be `'4'` for input `' 4 '`.
  - `setTables refuses a bad list without calling the database`: duplicate names reject with `'Two tables are both called 4.'`, and `reqs` has no `rpc/set_tables`.
  - `seatGuest writes table_id, and refuses a table the event doesn't have or the stage`: give the event `tables: [{ id:'t1', name:'1', … }, { id:'t2', name:'Stage', shape:'stage', seats:0, … }]`. Seating at `t1` PATCHes with body `{ table_id: 't1' }`. Seating at `t9` or `t2` rejects with `'That table is gone. Reload the page.'`. `''` PATCHes `{ table_id: '' }` with no event lookup needed.
  - `freeing a ticket also clears its table`: `updateTicket(ev, '0001', { name: '', clearExtra: true })` PATCH body contains `table_id: ''`.
  - `a check-in reports the guest's table`: `rpc.check_in` returns a ticket row with `table_name: 'VIP'` and `event_checked_in: 1`, so `outcome.table` is `'VIP'`. When `table_name: ''`, `outcome.table` is undefined.
  - `an event lists its tables, and a ticket its table`: `getEvent` maps `tables` and `listTickets` maps `table_id` to `tableId`.
- [ ] **Step 3: Run the tests and check they fail.** `npx vitest run src/lib/store-supabase.test.ts` should FAIL on the new tests.
- [ ] **Step 4: Implement** the store functions above and add `setTables` and `seatGuest` to the `store.ts` re-export list.
- [ ] **Step 5: Run** `npx vitest run` and `npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 6: Commit** with the message `feat(seating): tables and seats in the database and store`.

### Task 3: Guest upload seats guests

**Files:**
- Modify: `src/lib/csv.ts`, `src/lib/csv.test.ts`, `src/app/actions.ts` (`importGuestsAction`), `src/app/admin/tickets/ImportGuests.tsx`, `src/app/admin/tickets/page.tsx`

**Interfaces:**
- Consumes: `findTable` (Task 1), `TicketPatch.tableId` (Task 2).
- Produces:
  - `GuestRow` gains `table: string` (the raw cell, `''` when there's no column).
  - `parseGuestCsv(text, columns)`: with a header, the cell that equals `table` (any case, trimmed) is the Table column. An event's own column whose name is `table` (any case) is **not** matched (it is left out of `extraAt`). Without a header, `table` is `''`.
  - `planImport(existing, rows, tables: SeatTable[] = [])` returns `{ patches, unknown, unknownTables: string[] }`. A non-blank `table` matched by `findTable` adds `tableId` to the patch. An unmatched one goes to `unknownTables` (deduplicated, in first-seen order) while the row's other cells still patch.
  - `importGuestsAction` returns `unknownTables` too. `ImportGuests` lists them in its summary, for example "No table called 12 or VIP 3. Those guests weren't seated."
  - `ImportGuests` gets the prop `tableClash: boolean`, true when `event.columns` has a column named `table` (any case). It then shows a warning: "This event has its own Table column. A Table column in your file now seats guests on the Seating page instead of filling it."
  - The import help text mentions the optional Table column.

- [ ] **Step 1: Write the failing tests** in `csv.test.ts`:
  - `parseGuestCsv('Ticket,Name,Table\n1,Ana,4\n2,Ben,').rows.map(r => r.table)` is `['4', '']`.
  - With `columns = [{ id: 'c1', name: 'Table' }]`, `parseGuestCsv('Ticket,Name,Table\n1,Ana,4', columns).rows[0]` has `extra: {}` and `table: '4'`.
  - Existing tests that compare whole rows now need `table: ''` added to their expected rows.
  - `planImport(['0001','0002','0003'], rows, [t('t1','4')])` for rows Table=`'4'`, `'99'` and `''` gives these patches: 0001 gets `tableId: 't1'`; 0002 has its name but no `tableId`; 0003 has its name and no `tableId`. `unknownTables` is `['99']`.
- [ ] **Step 2: Run the tests and check they fail.** `npx vitest run src/lib/csv.test.ts` should FAIL.
- [ ] **Step 3: Implement** the parser and `planImport`, pass `e.tables` in `importGuestsAction`, and add the UI prop and copy.
- [ ] **Step 4: Run** `npx vitest run` and `npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Commit** with the message `feat(seating): Table column in guest upload`.

### Task 4: Show the table at the door, the Desk and Tickets

**Files:**
- Modify: `src/app/scan/Scanner.tsx` (`Result`), `src/app/admin/page.tsx`, `src/app/admin/Desk.tsx`, `src/app/admin/GuestList.tsx`, `src/app/admin/tickets/TicketsTable.tsx`, `src/app/admin/tickets/page.tsx`

**Interfaces:**
- Consumes: `ScanOutcome.table`, `Ticket.tableId`, `EventInfo.tables`, `tableName` (Tasks 1–2).
- Produces: `Desk` and `GuestList` take `tables: SeatTable[]` (default `[]`). `TicketsTable` takes `tables?: SeatTable[]`.

- [ ] **Step 1: Scanner.** In `Result`, on both the green "Checked in" card and the red "Already used" card, show `Table {outcome.table}` as its own large, bold line directly under the name when `outcome.table` is set. Nothing shows when it's missing, including offline scans.
- [ ] **Step 2: Desk.** In `admin/page.tsx`, pass `event.tables` to `Desk`, and from there to `GuestList`. In `Guest`'s row, next to the name, show a pill "Table {name}" when `tableName(tables, t.tableId)` is non-empty. Use the same style as the "Group of" pill.
- [ ] **Step 3: Tickets.** Add a read-only **Table** column after the event's own columns. The cell is `tableName(tables, t.tableId)`, not editable. Pass `event.tables` from `tickets/page.tsx`, and include the table ids in the `key` so the table remounts after a change.
- [ ] **Step 4: Run** `npx tsc --noEmit`, `npx eslint` and `npx vitest run`. Expected: clean, all PASS.
- [ ] **Step 5: Commit** with the message `feat(seating): show the guest's table at the door, desk and tickets`.

### Task 5: The Seating page

**Files:**
- Create: `src/app/admin/seating/page.tsx` (server), `src/app/admin/seating/SeatingPlan.tsx` (client)
- Modify: `src/app/actions.ts`, `src/app/admin/AdminNav.tsx` (NAV item after QR codes), `src/app/admin/events/[name]/page.tsx` (a "Seating" link after QR codes), `src/app/HelpButton.tsx` (one short admin how-to)

**Interfaces:**
- Consumes: `setTables`, `seatGuest` (Task 2), the helpers from Task 1, plus the existing `EventPicker`, `pickableEvents`, `confirmDialog`, `toast`.
- Produces (actions.ts, `requireStaff('admin')`, wrapped in `attempt`, **no** open-event check):
  - `saveTablesAction(event: string, tables: SeatTable[]): Promise<ActionResult>`
  - `seatGuestAction(event: string, ticket: string, tableId: string): Promise<ActionResult>`

- [ ] **Step 1: Actions.** Add both actions. They reject a non-string `tableId` or a non-array `tables` with `'Something went wrong. Reload the page and try again.'`
- [ ] **Step 2: Page.** `/admin/seating?event=…` follows the shape of `admin/tickets/page.tsx`: `requireStaff('admin')`, an empty state with no events, an `EventPicker`, and `listTickets` loaded early. It renders `<SeatingPlan key={event.name} event={event.name} tables={event.tables} tickets={tickets} />`. Add the nav item (label "Seating", a simple table icon in the file's `svg()` style) and the event page link.
- [ ] **Step 3: SeatingPlan.** This is a client component holding local state: `tables`, `seat` (a ticket → tableId map built from `tickets`), and `selected: string | null`.
  - **Toolbar:** "+ Round table", "+ Long table", and "+ Stage" (only while there is no stage). It also shows "N of M seated" (M is the named tickets). A new table gets `nextTableId`, the next free number as its name, 10 seats (round) or 8 (long), is placed at the plan's centre and is selected.
  - **Plan:** a `relative` box with a fixed aspect ratio (about 16:10). Each item is absolutely placed at `left: x*100%`, `top: y*100%` with `translate(-50%,-50%)`. A round table is a circle and a long table a rectangle, each showing its name and `count/seats`, with the count in the warning colour when it's over. The stage is a dark bar. Dragging uses `onPointerDown` with `setPointerCapture`, then `onPointerMove` updates x and y from the box's `getBoundingClientRect()`, clamped to 0–1. `onPointerUp` saves through `saveTablesAction` (and a click without movement selects instead). Items are focusable buttons. Arrow keys move the selected table by 1%, and the move saves.
  - **Side panel** (selected table): inputs for name and seats, a round/long toggle, and Delete (with `confirmDialog`; if guests are seated, it says they go back to Not seated yet). Below that is the seated guests list, each with an ✕ (`seatGuestAction(…, '')`), and an "Add guest" search over named tickets matching name or ticket number. Picking a guest seats them here, moving them if they're seated elsewhere.
  - **Not seated yet:** named tickets with no table, searchable. With a table selected, each has a "Seat here" button.
  - **Saving:** optimistic. On `{ error }` from an action, put the previous state back and `toast(error)`. Table edits (name, seats, shape) save on blur or Enter, not on every keystroke. After seating changes, call `router.refresh()`.
  - **On a phone:** the plan stacks above the panel. Keep it usable (big enough touch targets), but don't optimise beyond that.
- [ ] **Step 4: Help.** Add a short "Seating" how-to to the admin help in `HelpButton.tsx`, following the existing entries' style (`humanizer`). If `HelpButton.test.ts` pins the list of entries, update it.
- [ ] **Step 5: Run** `npx tsc --noEmit`, `npx eslint` and `npx vitest run`. Expected: clean, all PASS.
- [ ] **Step 6: See it in a browser** (`run` / `webapp-testing` skills). This needs the schema from Task 2 already run by the user in Supabase, so ask first and stop until they confirm. Use a throwaway event (for example "Seating Test"), deleted at the end with the user's OK. Check that you can: add two round tables and a stage, drag one table and reload to see it stays put, rename it, seat two guests from Not seated yet, overfill a 1-seat table to see `2/1` in warning colour, delete a table to see its guest back in Not seated yet, hand-check-in a seated guest on the Desk and see "Table …" there and on the result, and see the Table column on the Tickets page. Take screenshots at laptop and phone widths.
- [ ] **Step 7: Commit** with the message `feat(seating): seating page`.
