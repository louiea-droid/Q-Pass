# Guest columns: Address, plus your own columns per event

## Why
The guest table's free-text **Details** column becomes **Address** for every event. Some events need more (a phone number, a table number), so the admin can add their own named columns when creating or editing an event. Other events are untouched.

## What the admin gets
- Ticket table columns: **Name · Address · [extra columns…] · Note**.
- New event form and the event's **Edit details** dialog: a **Guest columns** block listing the extra columns (name box + ×) and **+ Add column**.
- Rename a column: values are kept. Remove a column: asks first, then deletes what was typed in it for every guest.
- Extra columns appear in the Tickets table and in the CSV download, the blank guest-list template and the guest upload (matched by column name). Not on the Desk or the door scanner, so those stay quick to read.
- Address replaces Details everywhere Details showed: Tickets table, Give tickets, the Desk guest list edit, CSV (header `Address`; uploads still accept `Info` or `Details`).

## Decisions
- Existing text in Details stays and shows as Address (same database field, `info`). The user can say later if some of it should move.
- Limits: up to 10 extra columns, names 1–30 characters, no two alike (any case), not `Ticket`, `Ticket type`, `Name`, `Address` or `Note(s)`.
- The event's own **Details** field (notes for volunteers) is a different thing and stays.

## Approaches
1. **Picked — a column list on the event, values in one field on each ticket.** `events.columns` = `[{ "id": "c1", "name": "Phone" }]`, `tickets.extra` = `{ "c1": "0917…" }`. Values are keyed by a fixed id, so renaming keeps them. One read for the table, as today.
2. A separate table of (ticket, column, value) rows: tidier in theory, but every table load becomes a join or a second request and the import does many more writes.
3. Fixed spare columns (extra1…extra5): no schema work per column, but a hard limit and the names live somewhere else anyway.

## Database
- `alter table events add column if not exists columns jsonb not null default '[]'`; `alter table tickets add column if not exists extra jsonb not null default '{}'`.
- `set_ticket_extra(p_event, p_ticket, p_values jsonb)`: `extra = extra || p_values` in one step, so two admins editing different columns of one guest don't overwrite each other. Returns false when the ticket doesn't exist.
- `set_columns(p_event, p_columns jsonb)`: saves the list and, in the same step, removes the values of columns no longer in it.
