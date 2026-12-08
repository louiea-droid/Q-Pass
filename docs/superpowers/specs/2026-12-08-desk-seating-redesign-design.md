# Desk and Seating redesign

**Status:** Approved by the user on 2026-12-08.
**Mockups:** https://claude.ai/artifact/45cTt4BoNpXpMVBndqZdYG. The user picked **Desk B** and **Seating B**; artboards marked "(picked)".

## Why

The Desk was restructured on 2026-12-07 ([2026-12-07-desk-redesign-design.md](2026-12-07-desk-redesign-design.md)), but without a visual design pass. The user asked for both pages to be redesigned with the design skills, from mockups they choose between. The Desk is the admin's event-night screen and should read **like a dashboard**. The Seating page is where the room is planned before the night.

## Decided by the user

- **Desk B, as a dashboard.** A row of number tiles at the top, then one large guest search, the picked guest shown as a card, and Live activity and Check-ins by person below.
- **Two new table tiles on the Desk, counted from who has arrived tonight:**
  - **Tables empty:** tables where none of the guests seated there has checked in. A table with no guests seated also counts. The stage never counts.
  - **Tables with free seats:** tables whose seat count is above the number of their guests who have checked in. The tile also gives the total free seats ("42 seats free right now, for walk-ins").
- **Seating B: three columns.** Not seated on the left, the room map in the middle, the open table on the right.
- **Kept from their hand edits of the mockup:** in the Desk header, the event picker comes after Share scanner and Download list; the tiles say "of 320 People" and "Not Arrived".
- **Moving a seated guest (user, 2026-12-08): keep both searches.** The open-table column keeps its **Add guest** search, which also finds guests seated elsewhere and moves them here ("at X, moves here", today's behaviour in `SeatingPlan.tsx:254-283`). The map keeps its "where does X sit?" search (`SeatingPlan.tsx:144-154`).

## Desk (`/admin`)

From the top:

1. **Header:** event name, venue and status, then Share scanner, Download list and the event picker, in that order.
2. **Tiles** (a 6-column grid on computers):
   - **Arrived** (spans 2): `214 of 320 People` (user's wording) with its progress bar, on the dark primary background. This is the one bold element.
   - **Not Arrived** (user's wording), then one tile per ticket type (`160 / 250`), then **Tables** (number of tables, not counting the stage).
   - **Tables empty** and **Tables with free seats**, each spanning half the row. Each is a button that opens a list of those tables underneath, e.g. "Table 16: 14 free" or, for empty tables, just the table name. Clicking a table in that list opens the room map with that table lit (the existing on-demand map).
   - The table tiles are hidden when the event has no tables. Ticket-type tiles are hidden when there are none, as today.
3. **Find a guest:** one large search box (name, ticket number or table, as today).
   - **Empty search:** the full guest list with its filters and paging, as today.
   - **Typing:** the matching guests on the left.
   - **The picked guest** opens as a card on the right: ticket and type, name, group, a mini view of the room with their table lit, "6 of 8 seats taken tonight, 2 free", and a large **Check in {first name}** button. The card's ⋯ menu holds Edit, Undo check-in and Remove, as the row menu does today. An arrived guest's card shows when they arrived and by whom instead of the button.
4. **Live activity** (wider) and **Check-ins by person**, side by side below.

## Seating (`/admin/seating`)

- **Header:** "Seating", the event, a **seated progress bar** ("296 of 320 seated, 24 to go") and the event picker.
- **Left, Not seated:**
  - the count, a search box (name or ticket number), and the unseated guests;
  - each guest has a **Seat** button that seats them at the table open on the right. With no table open, the button is disabled and the hint says to open a table first;
  - dragging a name onto a table on the map also seats them.
- **Middle, room map:** the existing editable map. A small floating toolbar on the map adds Round, Long and Stage. Each table shows its name and `seated/seats`. A table over its seat count is amber.
- **Right, the open table:**
  - its name and `6 of 8`, a row of seat dots (filled for seated guests);
  - the guests with a remove (×) button, then one "Empty seat" line per free seat;
  - Table settings: rename, seats, shape and rotate;
  - Delete table at the bottom.
  - With no table open, it shows a short "Click a table on the map" message.

## Phones and tablets

- **Desk:** the tiles run 2 across, with Arrived full width. Then search, the guest card under the list, Live activity, then Check-ins by person.
- **Seating:** the columns stack in this order: map, open table, Not seated.

## Non-goals

- No database, API or schema changes. Everything the tiles need is already loaded: tickets carry `tableId` and `checkedInAt`, and the event carries `tables` with `seats`.
- No change to the scanner, tickets, QR codes or check-in rules.
- No new dependencies.

## Anti-goals

- Check in must never be hidden behind a menu. It stays the biggest button on the guest card and stays on the rows.
- No action the Desk has today goes missing: Edit, Undo check-in and Remove stay.
- The Seating map must not get too small to drag tables at 1280px.

## Approaches considered

- **Desk A: Live board.** The arrivals count as a hero panel, with the guest list below. Not picked.
- **Desk B: Help desk.** Search first, with the picked guest as a card. **Picked**, and made into a dashboard with the tile row.
- **Seating A: Map first.** A full-width map with a floating table card and a Not seated strip below. Not picked.
- **Seating B: Three columns.** **Picked.**

## My calls (open to correction)

- **Group rows in Not seated** (the mockup's "Youth group, 6 guests, seat together") are left out of this round: seating a whole group at once is new behaviour. Say if you want it.
- The All / Groups / KIDS filter chips in the Not seated mockup are left out; search covers it.
- "Tables" counts real tables, not the stage.
- The table-tile counts update with the Desk's existing poll.

## Settled by the builder check

- **Counts stay current:** the Desk poll already calls `router.refresh()` when check-ins change (`Desk.tsx:95`), so the tiles refresh with it.
- **Lit tables:** the mini map and "open the map with that table lit" reuse `SeatingView`'s `lit` (`src/app/seating/SeatingView.tsx:42`) and `showTable` (`Desk.tsx:66-77`).
- **The Desk's Room map** keeps its `<details>` section, under the search, so the table tiles and Table tags have something to open.
- **"of 320 seated"** on Seating means named guests (`isGiven`, `SeatingPlan.tsx:39-42`), as today. **Free seats** = `max(0, seats − checked-in guests at that table)`, so an over-full table gives 0. An empty table counts in both tiles.
- **Picking a guest:** clicking a row opens the card, with or without a search. Rows keep their own Check in button and ⋯ menu. In the card's menu, "Remove" is today's "Remove name", shown only for a named guest who hasn't arrived (`GuestList.tsx:315-334`).
- **Card edge cases:**
  - an unseated guest, or an event with no tables, gets no mini map;
  - a ticket with no name reads "Check in 207";
  - a closed event shows no Check in button.
- **Over-full colour:** there's no amber token, so use `note`/`note-ink` (or `gold`) from `globals.css`. Today it's `text-bad-text` (`FloorMap.tsx:116`).
- **Big tables:** list "Empty seat" lines up to about 10, then "+N more". Sort the tile lists by table name. The tile grid wraps when there are many ticket types.
- **Dragging a name onto the map:** HTML drag and drop. The Seat button covers touch screens and keyboards.
- **Width at 1280px:** fixed side columns of about 16rem and 20rem, and the map takes the rest. Check it in the browser.

## Left to the builder

- Exact spacing and sizes, using the app's tokens (`bg-primary`, `bg-surface`, `bg-note`/`text-note-ink` for the empty-tables tile, `accent` for Check in).
- Where the counting lives: one small pure function, e.g. `tableTonight(tables, tickets)` in `src/lib/seating.ts`, with a unit test covering an empty table, a table with free seats, an over-full table and the stage.
- **Browser check:** Desk and Seating at 1280px and 390px, in light and dark, with an event that has no tables and one that has.
