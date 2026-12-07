# Desk redesign: one arrivals count, one search, map on demand

## Why
The Desk is the admin's event-day screen. Today it's hard to read at a glance:
- The arrival numbers mix "expected (named) guests" with "checked in without a name" and "checked in altogether", and only the first is big.
- There are two search boxes (Find a guest, Find a guest's table) for the same people.
- The action log shows about 5 of its 12 entries.
- The room map is very tall and always open at the bottom.

## Decisions (user's)
- **Layout A** from the mockups: number tiles on top; Guests on the left; Live activity and check-ins per person on the right; the room map opens on demand.
- **One arrivals count.** Named and unnamed tickets count the same: a ticket with no name just means it wasn't given out by name. No "checked in without a name" number anywhere on the Desk.

## Design
- **Header:** unchanged (event name, status, event picker, Share scanner, Download list).
- **Tiles row:**
  - **Arrived:** `11 of 80 tickets` (all checked-in tickets of all tickets), with the progress bar. Widest tile.
  - **Not here yet:** total minus arrived.
  - **One tile per ticket type** (for example, ADU LTS `6 / 50`, KIDS `5 / 30`), the existing per-category counts. None when the event has no ticket types.
  - On a phone, Arrived spans the full width, with the other tiles in a row below.
  - The "Last update failed" note stays, under the tiles.
- **Guests (left, wider):** the existing list, with paging and filters, plus:
  - One search: name, ticket number, or table (`13` or `Table 13` finds guests at that table). *(My call: table search replaces the second search box.)*
  - Each row: ticket, name, Group and Table tags, and arrival status. **Check in** stays as a visible button. Edit, Undo check-in and Remove move into a **⋯ menu** on the row.
  - Tapping a row's **Table tag** opens the room map and lights up that table.
  - **Room map:** a collapsible section under the list, closed by default, with the view-only map and its table pop-up. It's hidden when the event has no tables. The separate "Find a guest's table" box goes away.
- **Right column:**
  - **Live activity** (was "Action log"): the latest 12, one compact row each (dot, name or ticket, what happened, time and who), so all 12 fit without scrolling on a laptop.
  - **Check-ins by person:** unchanged.
- **Phone order:** tiles, Guests, Live activity, Check-ins by person.

## Non-goals
- No change to data, the database, APIs, check-in, QR codes, or the scanner.
- No change to the Tickets page.

## Anti-goals
- Hiding Check in behind a menu (it's the Desk's main action).
- Losing any action the Desk has today: Edit, Undo and Remove all stay, in the ⋯ menu.

## Approaches considered
- **A: Dashboard** (picked): numbers first, one search, map on demand.
- **B: Tabs** (Guests, Seating, Activity): calmer, but you can't watch activity while helping a guest.
- **C: Help desk**: one big search with the picked guest's table on the map; the full list behind a click.

## Left to the builder (my calls, open to correction)
- The "No name" filter chip stays on the guest list. It filters the list and is not a count, and it's useful for finding tickets to fill in.
- The ⋯ menu is a native popover or `<details>`-style menu that works with the keyboard and closes on Esc.
- Exact spacing, sizes, and wording, following the app's styles.
