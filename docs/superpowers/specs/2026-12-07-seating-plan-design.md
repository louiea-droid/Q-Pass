# Seating plan

## Why
Admins plan who sits at which table before an event. The guest list is still being filled in, so seating happens a few names at a time as they come in. Today an admin can add a "Table no." guest column, but nothing shows the room or who sits at each table. On event day the door and the desk need to tell a guest where to sit.

## Goals
- **A floor plan for each event.** The admin adds round or long tables and drags them to where they are in the venue. Each table has a name ("1", "VIP"), a number of seats, and shows how full it is ("8/10").
- **Seat guests one at a time.** Click a table to open its guest list on the side, add a guest by searching for their name, or remove one. A **Not seated yet** list shows the named guests who don't have a table.
- **Change tables any time.** Move, rename, resize or delete a table. When a table is deleted, its guests go back to Not seated yet.
- **Find my table at the door.** After a scan, the scanner shows the table under the guest's name ("Ana Cruz · Table 4").
- **Find my table at the desk.** The Desk guest list (search by name or ticket number) shows each guest's table.
- **Bulk seating by upload.** A "Table" column in the guest upload seats guests at the table with that name.
- The Tickets page shows each guest's table.

## Non-goals
- Seats around a table, or who sits next to whom (option C in the mockups).
- A page where guests look up their own table.
- Printing the floor plan.
- Room features other than a Stage marker (walls, doors, a dance floor).

## Anti-goals
- Two guest lists that drift apart: seating uses the same tickets as everything else.
- Losing a guest's seat by accident, for example through a deleted table, a rename, or an upload that leaves the Table cell blank.
- A heavier scanner. The door screen adds one line of text and no extra request.

## Approaches
1. **A Seating page, with the table saved on the ticket (picked).** The event keeps its tables. Each ticket keeps the id of its table. Scanner, desk, Tickets page and upload read it from there.
2. Reuse the existing "Table no." guest column. No database change, but the map is only as good as the typing: "Table 1" and "table 1" become two tables, and an empty table can't exist until someone sits at it.
3. A separate seating section with its own guest list. The names drift away from the tickets, guests get typed in twice, and the scanner can't show a table without extra linking.

## Decisions
- **Data** (added to `supabase/schema.sql`; the user runs it in the Supabase SQL Editor):
  - `events.tables jsonb not null default '[]'`: `[{ "id": "t1", "name": "1", "shape": "round" | "long", "seats": 10, "x": 0.25, "y": 0.4 }]`. `x`/`y` are fractions (0–1) of the plan's width and height, so the plan fits any screen. Ids are `t1`, `t2`…, made the way `nextColumnId` makes column ids, and never reused.
  - `tickets.table_id text not null default ''`: the id of the guest's table, `''` when not seated. Renaming a table keeps everyone seated.
  - A Stage marker is stored in `tables` with `shape: "stage"`, so it can be dragged like a table. It has no seats and can't be given guests.
- **Page:** `/admin/seating?event=…`, a new **Seating** item in the admin nav, and a Seating link on the event page next to Tickets and QR codes. Admins only, like Tickets.
- **Dragging** uses the browser's own pointer events (mouse and touch). No new dependency.
- **Saving:** table changes (add, move, rename, seats, delete) save as a whole `tables` list for the event. Moving a table saves when it is dropped. Seating or unseating a guest saves that one ticket. Deleting a table also clears `table_id` on its tickets, in the same database call.
- **One admin seats at a time** (user's answer). The whole-list save needs no guard against two people editing the same plan at once. On event day an admin can still add guests to open seats, and the door and desk show the new table straight away.
- **Full tables:** a table can be overfilled. It shows "11/10" in a warning colour instead of blocking, because plans change.
- **Who can be seated:** tickets with a name. Several tickets under one name (a family) appear as separate guests, each with its ticket number.
- **Scanner:** `check_in` returns the table's name with the ticket. The result screen shows "Table 4" under the name. If the guest has no table, it shows nothing. Offline scans show no table.
- **Upload:** the "Table" header matches a table by name, ignoring case and spaces. A blank cell keeps the current seat, as other blank cells already do. A name that matches no table is reported as a problem in the import summary; it doesn't create a table.
- **Tickets page:** a read-only Table column. Seating is changed only on the Seating page.
- An event's own column called "Table no." (or anything else) is left alone. The admin can delete it once seating is in use.
- *(My call)* "Table" becomes a reserved guest-column name, like Name and Note. In an upload, a "Table" header always seats guests. If an event already has its own column named exactly "Table", the upload screen warns that the file's Table column now seats guests instead of filling that column.
- *(My call)* Table names are unique, ignoring case and spaces. An upload never matches the Stage.
- *(My call)* Adding a guest who already sits at another table moves them. Removing a guest's ticket ("Remove" on Tickets or Desk) also clears their table.
- *(My call)* Seating stays editable after an event is closed.

## Left to the builder
- Exact look of tables, the side panel and the Not seated yet list, following the app's existing styles.
- How the plan behaves on a phone (it must stay usable, but seating is mainly done on a laptop).
- Snapping or grid alignment while dragging.
- Wording on screen.
