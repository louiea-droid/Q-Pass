# Guest Columns Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Details becomes Address; admins add their own named guest columns per event.

**Architecture:** `events.columns` (jsonb list of `{id, name}`) and `tickets.extra` (jsonb `{id: value}`), written through two SQL functions. A small `src/lib/columns.ts` holds the rules; the Tickets table, event forms and CSV read the event's columns.

**Tech Stack:** Next.js (app router, server actions), Supabase REST + SQL functions, Vitest.

**Spec:** `docs/plans/2026-11-30-guest-columns-design.md`

## Global Constraints
- Up to 10 extra columns; names trimmed, 1–30 characters, unique ignoring case, not `Ticket`, `Ticket type`, `Name`, `Address`, `Note`, `Notes`.
- Column ids `c1`, `c2`… (next = highest number + 1, never reused within an event).
- Label is **Address** everywhere the guest field `info` shows; database field stays `info`.
- Run tests/tsc/lint from PowerShell. Never write to the live database; the user runs `supabase/schema.sql`.

## Review Focus
1. Renaming a column keeps its values (same id). Test in Task 1 (`columnProblem` accepts a rename) and Task 2 (`setColumns` sends ids unchanged).
2. Removing a column deletes its values in the same step as saving the list (`set_columns`), and the UI asks first. Task 2 + Task 4.
3. CSV upload with a header naming an extra column fills it; a column the event doesn't have is ignored; blank cells change nothing. Task 3.
4. Two columns differing only in case (`Phone`, `phone`) are refused. Task 1.
5. Old CSVs with `Info` or `Details` headers still upload into Address. Task 3.

---

### Task 1: Types and column rules
**Files:** Modify `src/lib/types.ts`; Create `src/lib/columns.ts`, `src/lib/columns.test.ts`; add `columns: []` / `extra: {}` to every `EventInfo` / `Ticket` literal (`grep -rn "categories: \[\]" src`).

**Produces:** `type GuestColumn = { id: string; name: string }`; `EventInfo.columns: GuestColumn[]`; `Ticket.extra: Record<string, string>`; `columnsProblem(columns: GuestColumn[]): string | null`; `nextColumnId(columns: GuestColumn[]): string`; `cleanColumns(columns): GuestColumn[]` (trims names, drops blank-named rows).

- [ ] Tests: `nextColumnId([])==='c1'`, `nextColumnId([{id:'c1'},{id:'c4'}])==='c5'`; `columnsProblem` → `'Two columns are both called Phone.'` for Phone/phone, `'Address is already a column.'` for "address", `'Keep column names to 30 characters.'`, `'Up to 10 extra columns.'`, null for a valid list.
- [ ] Fail → implement → pass → commit `feat(columns): types and rules for guest columns`.

### Task 2: Database and store
**Files:** `supabase/schema.sql`, `src/lib/store-supabase.ts`, `src/lib/store.ts` (re-export), `src/lib/store-supabase.test.ts`, `src/app/actions.ts`.

**Consumes:** Task 1. **Produces:** `setColumns(event: string, columns: GuestColumn[]): Promise<void>` (validates with `columnsProblem`, calls `rpc/set_columns`); `updateTicket(event, ticket, patch: Partial<Pick<Ticket,'name'|'info'|'notes'>> & { extra?: Record<string,string> })` (extra via `rpc/set_ticket_extra`, throws `Ticket not found` on false); `createEvent` stores cleaned `columns`; `toEvent`/`toTicket` read `columns`/`extra` (default `[]`/`{}`). Actions: `updateEventAction` patch may carry `columns` → `setColumns`; `updateTicketAction` patch may carry `extra` (values trimmed).

- [ ] Schema: the two `alter table … add column if not exists` and both functions from the spec (security definer, `set search_path = public`, grant execute to service_role like the others).
- [ ] Tests with the fake: event row with `columns` maps through; `createEvent` with columns sends them cleaned; `setColumns` posts `{p_event, p_columns}` and refuses a bad list without a request; `updateTicket` with `{extra:{c1:'x'}}` posts `rpc/set_ticket_extra` `{p_event,p_ticket,p_values:{c1:'x'}}`.
- [ ] Fail → implement → pass → commit `feat(columns): store and schema for guest columns`.

### Task 3: CSV
**Files:** `src/lib/csv.ts`, `src/lib/csv.test.ts`, `src/app/api/export/route.ts`, `importGuestsAction` in `src/app/actions.ts`.

**Produces:** `ticketsCsv(tickets, categories = [], columns: GuestColumn[] = [])` header `Ticket,[Ticket type,]Name,Address,<extra names>,Notes,CheckedInAt,CheckedInBy,Method`; `parseGuestCsv(text, columns = [])` → `GuestRow.extra: Record<string,string>` (header cell equal to a column name, any case); info header regex `^(info|details|address)`; `planImport` puts non-blank extras in `patch.extra`; `guestTemplateCsv(tickets, columns = [])` header `Ticket,Name,Address,<extra names>,Notes`.

- [ ] Tests for each of the above, plus Review Focus 3 and 5.
- [ ] Fail → implement → pass → commit `feat(columns): guest columns in CSV download and upload`.

### Task 4: Screens
**Files:** Create `src/app/admin/events/GuestColumns.tsx`; modify `EventForm.tsx` (NewEvent + EditEvent dialog), `tickets/TicketsTable.tsx`, `tickets/page.tsx`, `tickets/GiveTickets.tsx`, `tickets/ImportGuests.tsx`, `GuestList.tsx`, README.

- [ ] `GuestColumns({ value, onChange })`: one row per column (name input, × button `aria-label="Remove column <name>"`), `+ Add column` (new row with `nextColumnId`), live `columnsProblem` message. NewEvent sends `columns`. EditEvent sends `columns` with the details save; if any saved column is gone, `confirmDialog` "Remove Phone? What's typed in it for every guest is deleted." first.
- [ ] TicketsTable: columns = Name, Address, the event's extras, Note. Row fields keyed `name|info|notes|x:<id>`; save sends changed base fields plus `extra` for changed `x:` keys. Page passes `event.columns`.
- [ ] Rename Details → Address in GiveTickets label, GuestList edit label ("Group or info" → "Address"), ImportGuests help text (lists extra column names too), README.
- [ ] `npm run lint`, `npx tsc --noEmit`, `npm test`; check in the browser with the `run` / `webapp-testing` skill only after the user has run the schema (live database). Commit `feat(columns): Address and your own guest columns on screen`.
