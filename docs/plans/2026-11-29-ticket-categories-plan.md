# Ticket Categories Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let one event hold several ticket categories (Adults `A-0001…A-1000`, Kids `K-0001…K-0300`), and convert the existing plain event into categories without losing names or check-ins.

**Architecture:** A ticket id becomes `\d{4}` (plain event, unchanged) or `[A-Z]-\d{4}`. `EventInfo` gains `categories: Category[]` (empty = plain). Pure helpers in `src/lib/qr.ts` + new `src/lib/categories.ts` do all parsing/labels, and both stores (`store-supabase.ts`, `store-sheets.ts`) gain `addCategory`. The UI reads the helpers; no screen parses ids itself.

**Tech Stack:** Next.js (App Router, server actions; read `node_modules/next/dist/docs/` before touching framework APIs, per AGENTS.md), TypeScript, Tailwind, Vitest, Supabase REST (PostgREST), Google Apps Script.

**Spec:** `docs/plans/2026-11-29-ticket-categories-design.md`

## Global Constraints

- UI copy says **"category"**, never "type".
- Category ticket id format exactly `<LETTER>-<4 digits>` (`A-0001`); plain events keep `0001`. The same text is stored, displayed, printed under the QR, and used as the PNG filename.
- Letter: one of A–Z, unique within the event. Name: 1–20 chars. Range: 1–9999, from ≤ to. Categories may overlap in numbers.
- Events without categories behave exactly as today (all existing tests keep passing unchanged except where a signature gains an optional parameter).
- Both stores implement every store function; `store.ts` types keep them in step.
- Categories can only be added, never edited or removed.
- Run `npm test` and `npm run lint` before each commit.

## Review Focus

1. **Event name ending in `-<letter>`** (e.g. `Fest-B`) with plain ticket `0001` → payload `Fest-B-0001` must check in at event `Fest-B`, not be read as event `Fest` ticket `B-0001`. Test in Task 1.
2. **Bare number typed at the door on an event with categories** (`57`) → no check-in, message `Add the letter: A-57 or K-57` (that event's letters, in category order). Test in Task 1.
3. **Lower-case / spaced typing** (`k57`, `k 57`, `K-0057`) → all `K-0057`. Test in Task 1.
4. **Converting an event that has check-ins** → names, info, notes, checked_in_at/by, method survive on the renamed ticket. Tests in Tasks 3 and 4.
5. **Give tickets run that switches letter** (`A10-K14`) → rejected as invalid, not expanded. Test in Task 2.

---

### Task 1: Ticket ids and category helpers

**Files:**
- Modify: `src/lib/types.ts` (add `Category`, `EventInfo.categories`, `ScanOutcome.category`)
- Modify: `src/lib/qr.ts` (`normalizeTicket`, `parsePayload`, `ticketRange`)
- Create: `src/lib/categories.ts`
- Test: `src/lib/qr.test.ts`, create `src/lib/categories.test.ts`

**Interfaces:**
- Produces:
  - `type Category = { name: string; letter: string; from: string; to: string }` (`from`/`to` 4-digit strings)
  - `EventInfo.categories: Category[]` (required; `[]` for plain events)
  - `ScanOutcome.category?: string` (category name, for the result card)
  - `normalizeTicket(v: string | number): string | null`: `'57'`→`'0057'`, `'k 57'`/`'K57'`/`'k-0057'`→`'K-0057'`, else null
  - `parsePayload(text: string, currentEvent?: string): { event: string; ticket: string } | null`
  - `ticketRange(from: string, to: string, letter = ''): string[]`: with a letter, `['K-0001', …]`
  - `ticketLetter(ticket: string): string` (`'K-0001'`→`'K'`, `'0001'`→`''`)
  - `categoryOf(event: Pick<EventInfo,'categories'>, ticket: string): Category | undefined`
  - `ticketLabel(event: Pick<EventInfo,'categories'>, ticket: string): string` (`'K-0012 · Kids'` or `'0012'`)
  - `eventTicketCount(event: EventInfo): number` (sum of category sizes, or plain range size)
  - `categoryProblem(existing: Category[], c: Category): string | null` (validates one new category against the list; messages below)
  - `typedTicketProblem(event: Pick<EventInfo,'categories'>, ticket: string): string | null` (bare number on a categorized event → `Add the letter: A-57 or K-57`, using the typed number without padding)

- [ ] **Step 1: Write failing tests** in `qr.test.ts` (add to existing describes) and new `categories.test.ts`:

```ts
// qr.test.ts
expect(normalizeTicket('K57')).toBe('K-0057')
expect(normalizeTicket('k 57')).toBe('K-0057')
expect(normalizeTicket('k-0057')).toBe('K-0057')
expect(normalizeTicket('KK57')).toBeNull()
expect(normalizeTicket('K12345')).toBeNull()
expect(parsePayload('TAC 50th Thanksgiving 2027-K-0001')).toEqual({ event: 'TAC 50th Thanksgiving 2027', ticket: 'K-0001' })
expect(parsePayload('Fest-B-0001', 'Fest-B')).toEqual({ event: 'Fest-B', ticket: '0001' })   // Review Focus 1
expect(parsePayload('Fest-B-0001', 'Fest')).toEqual({ event: 'Fest', ticket: 'B-0001' })
expect(parsePayload('Fest-B-0001')).toEqual({ event: 'Fest', ticket: 'B-0001' })           // no hint: letter form wins
expect(ticketRange('0001', '0002', 'K')).toEqual(['K-0001', 'K-0002'])

// categories.test.ts
const ev = { categories: [{ name: 'Adults', letter: 'A', from: '0001', to: '1000' }, { name: 'Kids', letter: 'K', from: '0001', to: '0300' }] }
expect(ticketLetter('K-0001')).toBe('K'); expect(ticketLetter('0001')).toBe('')
expect(categoryOf(ev, 'K-0005')?.name).toBe('Kids')
expect(ticketLabel(ev, 'K-0012')).toBe('K-0012 · Kids')
expect(ticketLabel({ categories: [] }, '0012')).toBe('0012')
expect(eventTicketCount({ ...ev, ticketFrom: '', ticketTo: '' } as EventInfo)).toBe(1300)
expect(typedTicketProblem(ev, '0057')).toBe('Add the letter: A-57 or K-57')               // Review Focus 2
expect(typedTicketProblem(ev, 'K-0057')).toBeNull()
expect(typedTicketProblem({ categories: [] }, '0057')).toBeNull()
expect(categoryProblem(ev.categories, { name: 'Kids 2', letter: 'K', from: '0001', to: '0010' })).toBe('Letter K is already used.')
expect(categoryProblem([], { name: '', letter: 'A', from: '0001', to: '0010' })).toBe('Give the category a name.')
expect(categoryProblem([], { name: 'Adults', letter: '1', from: '0001', to: '0010' })).toBe('The letter must be one letter, A to Z.')
expect(categoryProblem([], { name: 'Adults', letter: 'A', from: '0010', to: '0001' })).toBe('The first ticket must come before the last.')
expect(categoryProblem([], { name: 'Adults', letter: 'A', from: '0000', to: '0010' })).toBe('Use ticket numbers from 1 to 9999.')
```

- [ ] **Step 2:** `npx vitest run src/lib/qr.test.ts src/lib/categories.test.ts` → FAIL (missing exports).
- [ ] **Step 3:** Implement. `parsePayload` builds up to two candidates (letter split `^(.+)-([A-Z]-\d{4})$`, plain split `^(.+)-(\d{4})$`), keeps those with a valid event name, returns the one whose event equals `currentEvent`, otherwise the letter one, otherwise the plain one. Add `categories: []` wherever an `EventInfo` literal exists so `tsc` passes (`npx tsc --noEmit`).
- [ ] **Step 4:** `npm test` → all pass; `npx tsc --noEmit` → clean.
- [ ] **Step 5:** Commit `feat(tickets): category ticket ids and helpers`.

### Task 2: Lists, filters, counts, CSV

**Files:**
- Modify: `src/lib/groups.ts` (`parseTicketList`), `src/lib/display.ts` (`matchTicket`, add `categoryCounts`), `src/lib/csv.ts` (`ticketsCsv`)
- Test: `src/lib/groups.test.ts`, `src/lib/display.test.ts`, `src/lib/csv.test.ts`

**Interfaces:**
- Consumes: `normalizeTicket`, `ticketLetter`, `categoryOf`, `Category` (Task 1)
- Produces:
  - `parseTicketList(text)`: same return shape; numbers come back normalized (`'K-0012'` or `'0012'`)
  - `matchTicket(t, query, filter, letter = '')`: `letter` non-empty → only tickets with that letter; query matching is case-insensitive on the ticket too (`k-00` finds `K-0012`)
  - `categoryCounts(categories: Category[], tickets: { ticket: string; checkedInAt: string }[]): { name: string; letter: string; total: number; here: number }[]` (category order)
  - `ticketsCsv(tickets, categories: Category[] = [])`: when categories non-empty, a `Category` column after `Ticket`

- [ ] **Step 1: Failing tests:**

```ts
expect(parseTicketList('A-12, k5 K10-12').numbers).toEqual(['A-0012', 'K-0005', 'K-0010', 'K-0011', 'K-0012'])
expect(parseTicketList('K-10–K-12').numbers).toEqual(['K-0010', 'K-0011', 'K-0012'])
expect(parseTicketList('A10-K14')).toEqual({ numbers: [], invalid: ['A10-K14'] })        // Review Focus 5
expect(parseTicketList('12, 10-11').numbers).toEqual(['0012', '0010', '0011'])            // plain unchanged
expect(matchTicket({ ticket: 'K-0012', name: '', info: '', checkedInAt: '' }, 'k-00', 'all')).toBe(true)
expect(matchTicket({ ticket: 'A-0012', name: '', info: '', checkedInAt: '' }, '', 'all', 'K')).toBe(false)
expect(categoryCounts(cats, [{ ticket: 'A-0001', checkedInAt: 'x' }, { ticket: 'K-0001', checkedInAt: '' }]))
  .toEqual([{ name: 'Adults', letter: 'A', total: 1, here: 1 }, { name: 'Kids', letter: 'K', total: 1, here: 0 }])
expect(ticketsCsv([ticket('K-0001')], cats).split('\r\n')[1].startsWith('="K-0001",Kids,')).toBe(true)
```

- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** `npm test` → pass. **Step 5:** commit `feat(tickets): category-aware lists, filter, counts, CSV`.

### Task 3: Supabase store + schema

**Files:**
- Modify: `supabase/schema.sql`, `src/lib/store-supabase.ts`
- Test: `src/lib/store-supabase.test.ts`

**Interfaces:**
- Consumes: Task 1 helpers
- Produces (both stores must export the same):
  - `createEvent(e: EventInfo)`: when `e.categories.length`, validate each with `categoryProblem` (against the ones before it), store `categories`, insert every category's tickets; `ticket_from`/`ticket_to` = lowest `from` / highest `to` across categories (builder's call, recorded here).
  - `addCategory(event: string, category: Category, existing?: { name: string; letter: string }): Promise<void>`. `existing` is required when the event has no categories (it names the tickets it already has) and refused otherwise. It throws `Error` with the user-facing message on invalid input.
  - `toEvent` reads `categories` (default `[]`).

- [ ] **Step 1: schema.sql (append, re-runnable):**
  - `alter table events add column if not exists categories jsonb not null default '[]';`
  - drop and re-add the ticket check as `check (ticket ~ '^([A-Z]-)?\d{4}$')` (`alter table tickets drop constraint if exists tickets_ticket_check;` then `add constraint tickets_ticket_check …`).
  - `create or replace function add_category(p_event text, p_category jsonb, p_existing jsonb default null) returns void`: `security definer`, one transaction. If `p_existing` is not null: `update tickets set ticket = (p_existing->>'letter') || '-' || ticket where event = p_event and ticket ~ '^\d{4}$'`, and set `categories` to `[existing-with-the-event's-old-from/to, p_category]`. Otherwise append `p_category` to `categories`. Then insert `p_category`'s tickets via `generate_series`. Add the same revoke/grant lines as `check_in`.
- [ ] **Step 2: Failing tests** with the fake (extend it with `rpc.add_category` and `categories` on `eventsRows`):
  - createEvent with two categories POSTs `categories` and 1,300 tickets (`A-0001`…, `K-0300`).
  - addCategory on a plain event calls `rpc/add_category` with `p_existing: { name: 'Adults', letter: 'A', from: '0000', to: '1000' }` and `p_category` for Kids. Review Focus 4: the fake's `add_category` renames rows in `tickets`; assert a row that had `name: 'Ann', checked_in_at: 'x'` is now `A-0001` with both kept.
  - addCategory on a plain event without `existing` → throws `Name the tickets this event already has first.`
  - addCategory with a duplicate letter → throws `Letter K is already used.`, no rpc call.
- [ ] **Step 3:** implement. **Step 4:** `npm test` pass. **Step 5:** commit `feat(supabase): ticket categories and add_category`.

### Task 4: Google Sheet store

**Files:**
- Modify: `src/lib/store-sheets.ts` (`HEADERS.Events` gains `'Categories'`, reads `A2:H`, writes column H as JSON). `apps-script/Code.gs` needs no change: its `pad` already leaves `A-0001` as it is.
- Test: `src/lib/store-sheets.test.ts`

**Interfaces:** same `createEvent` / `addCategory` contract as Task 3.

- [ ] **Step 1: Failing tests** (existing fake `gas`):
  - listEvents parses column H JSON; blank/invalid H → `categories: []`.
  - addCategory converting a plain event: one `write` to `'<event>'!A2` with the renamed ids in sheet order (rows keep B–G untouched, Review Focus 4), then a `write` appending the Kids rows after the last row, then the Events row H updated.
  - createEvent with categories creates the tab sized to the total and writes all ids.
- [ ] **Step 2–4:** fail → implement → pass. **Step 5:** commit `feat(sheets): ticket categories`.

### Task 5: Server actions

**Files:**
- Modify: `src/lib/store.ts` (export `addCategory`; in `checkIn`, set `outcome.category = categoryOf(event, outcome.ticket)?.name` using `getEvent(args.event)`, inside the existing try so a failure never breaks the check-in), `src/app/actions.ts`

**Interfaces:**
- Produces:
  - `manualScanAction`: after `normalizeTicket`, `typedTicketProblem(await getEvent(event), ticket)` → return `{ result: 'not_found', message }`. The bad-input message becomes `Type a ticket number, like 0057` for plain events or `like K-0057` (first category's letter) for categorized ones.
  - `scanAction`: pass `event` as `currentEvent` to `parsePayload` (thread it through `checkIn`'s parse in both stores).
  - `addCategoryAction(event: string, category: Category, existing?: { name: string; letter: string }): Promise<ActionResult>` (admin, `requireOpenEvent`, `attempt`)
  - `createEventAction` passes `categories` through.
  - `giveTicketsAction`: `numbers` arrive already normalized by `parseTicketList`; keep `normalizeTicket` on them (idempotent for `K-0012`). Error copy `like 12, 57, 103` becomes `like A-12, K-5` when the event has categories.

- [ ] **Step 1:** `npx tsc --noEmit && npm test` → pass (logic is covered by Tasks 1–4).
- [ ] **Step 2:** commit `feat(actions): categories in scan, give, events`.

### Task 6: Events page

**Files:**
- Modify: `src/app/admin/events/EventForm.tsx`, `src/app/admin/events/page.tsx`

- [ ] **Step 1: NewEvent.** Below the "Ticket numbers" fieldset, add a `+ Add category` text button. Pressing it replaces the single range with category rows (Name, Letter (1 char, auto-filled with the first letter of the name until edited), From, To, ticket count, remove-row ×), starting with two empty rows. Validate live with `categoryProblem` and show the total. Submit sends `categories` and leaves `ticketFrom/To` for the store to derive.
- [ ] **Step 2: EditEvent.** Add a "Ticket categories" block inside the details panel:
  - Plain event: a `Split into categories` button opens two rows. Row 1 is "Tickets you already have (0001–1000)" with Name + Letter only. Row 2 is the new category, with Name, Letter, From and To. Show the warning `QR codes you downloaded before this stop working. Download them again after splitting.` Submitting calls `addCategoryAction(event, newCat, existing)`.
  - Event with categories: list them, plus `+ Add category` (one row) → `addCategoryAction(event, cat)`.
  - Hidden when the event is closed, matching the existing edit rules.
- [ ] **Step 3: Event card** "Tickets" line: for categories, `Adults A-0001–A-1000 · Kids K-0001–K-0300` with the total from `eventTicketCount`.
- [ ] **Step 4:** `npm run lint && npx tsc --noEmit`. The only database is the live one, so the UI check uses throwaway events (`Cat Test` with categories, and a plain `Cat Test 2` to split), never the real Thanksgiving event. Get the user's OK before creating them and before deleting them afterwards.
- [ ] **Step 5:** commit `feat(events): create and split events into categories`.

### Task 7: Scanner, QR codes, desk, tickets screens

**Files:**
- Modify: `src/app/scan/page.tsx` + `Scanner.tsx`, `src/app/admin/qr/page.tsx` + `QrCodes.tsx`, `src/app/admin/page.tsx` + `Desk.tsx`, `src/app/admin/tickets/TicketsTable.tsx` + `GiveTickets.tsx`, `src/app/admin/GuestList.tsx`, `src/app/api/export/route.ts`

- [ ] **Step 1: Scanner.** The page passes `letters: Record<string, string[]>` (event → its category letters). ManualEntry gets `inputMode="text"`, `autoCapitalize="characters"`, no `pattern`, and placeholder `K-0057` (first letter) or `0057`. The result card shows `outcome.category` after the ticket number (`Ticket K-0012 · Kids`).
- [ ] **Step 2: QR codes.** The page passes the event's `categories`. For each category, render one `QrCodes` section with a heading `Kids · K-0001 to K-0300`, `all = ticketRange(from, to, letter)`, zip name `<event>-Kids-QR-codes.zip`, and PNG caption = `ticketLabel` text (font auto-shrinks to fit 480px). Plain events are unchanged. The search placeholder becomes `Number, or a run like K-500-600` for categories.
- [ ] **Step 3: Desk.** Pass `categories`. Under the Arrivals card numbers, show one line per category from `categoryCounts(categories, tickets)`: `Adults 412 / 1,000 · Kids 87 / 300`. The desk already calls `router.refresh()` on new check-ins, so the line updates without new polling.
- [ ] **Step 4: Tickets + GuestList.** When the event has categories, add a category chip group (All / Adults / Kids) feeding `matchTicket`'s `letter`. The GiveTickets input becomes `inputMode="text"` with an example placeholder `A-12, K-5`. Export passes `event.categories` to `ticketsCsv`.
- [ ] **Step 5:** `npm run lint && npx tsc --noEmit && npm test`. Use the `run` skill on the throwaway event: scan a K QR from the QR page image (or type `k5`), check the desk line and the filter, download the CSV.
- [ ] **Step 6:** commit `feat(ui): categories on scanner, QR codes, desk, tickets`.

### Task 8: Go live on the real event (with the user)

- [ ] **Step 1:** The user pastes the updated `supabase/schema.sql` into Supabase SQL Editor → Run. (I can't run DDL through the REST key.)
- [ ] **Step 2:** On Events → TAC 50th Thanksgiving 2027 → Split into categories: existing = Adults · A; new = Kids · K · 1–300.
- [ ] **Step 3:** Verify read-only via REST: 1,300 tickets; 59 named and 53 checked in, all now `A-` ids; 300 `K-` ids.
- [ ] **Step 4:** Download the QR codes for both categories.

---

## Amendments after pulling GitHub main (2026-11-29)

Main gained 64 commits: the Google Sheet store was removed, ticket numbers may run past 9999 (4–9 digits), events can add or remove tickets (`addTickets`/`removeTickets`), each event has its own page (`/admin/events/[name]`), scans go through `POST /api/scan`, and the phone can queue scans offline (`src/lib/offline.ts`).

- **Task 4 (Sheets) is dropped.** Only Supabase remains.
- **Digits:** category tickets follow the same digit rule as plain ones: `K-0057`, `K-12345` (4–9 digits, no extra leading zeros). The schema check becomes `^([A-Z]-)?(\d{4}|[1-9]\d{4,8})$`. In `categoryProblem`, the range limit becomes "1 up to 999,999,999", and the event total must stay ≤ `MAX_TICKETS`.
- **Add/remove tickets** (`addTickets`/`removeTickets` and its UI on the event page) works on plain events only. For an event with categories, the UI hides it and the store refuses with `This event has categories; add a category instead.`
- **Task 5 also covers** `src/app/api/scan/route.ts` (the same manual-entry rule as `manualScanAction`) and `src/lib/offline.ts` (`ticketOf` passes `s.event` to `parsePayload`; offline manual entry on an event with categories is checked on the phone by the Scanner, which knows the letters).
- **Task 6 targets** the event page (`src/app/admin/events/[name]/page.tsx`, `parts.tsx`, `EventForm.tsx`), not the old event cards.
- **Rename (user request):** "Check-in desk" → "Desk" (done in its own commit).
