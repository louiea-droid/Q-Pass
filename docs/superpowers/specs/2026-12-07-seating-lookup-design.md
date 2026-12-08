# Seating lookup: table pop-up, search, and the map for volunteers

Follows `2026-12-07-seating-plan-design.md` (built on branch `seating-plan`).

## Why
On event day, guests ask "where do I sit?" before or after they're scanned. Volunteers at the door and admins at the desk need to find a guest's table fast and point to it on the map. On the Seating page, the side panel that lists a table's guests is easy to miss, so admins want the list in a pop-up instead.

## Goals
- **Pop-up for a table.** Clicking a table opens a pop-up in the middle of the screen with the table's name, how full it is (`8/10`), and its guests' names in large type, each with its ticket number.
  - On the **Seating page**, the pop-up replaces the side panel and holds everything the panel had: add guest, remove guest, rename, seats, round/long, delete.
  - On the **view-only map**, it only lists the names.
- **Search by name or ticket number** on the Seating page, the Desk, and the scanner's map. Results show the guest and their table ("Ana Cruz · 0057 · Table 4"). Picking a result lights up that table on the map and opens its pop-up. A guest with no table shows "Not seated yet".
- **A view-only map on the Desk.** It shows the same plan as the Seating page with the search, and has no dragging or editing.
- **"Find a table" on the scanner.** A button on the scanner screen opens the view-only map with the search, for the event being scanned. It's open to every signed-in staff member, scanners included (user's choice).

## Non-goals
- Uploading a picture of the venue as the map's background (user dropped it).
- A page for guests to look up their own table.

## Anti-goals
- A volunteer accidentally moving or editing a table. The view-only map has no drag, no keyboard moves and no edit controls.
- Volunteers seeing more about guests than they need. The scanner's data has names and tables only: no ticket numbers (user's choice, 2026-12-07: a volunteer could look up a name and type its number in at the door; lost tickets go to an admin), address, notes or extra columns. The scanner's search is by name only.
- Slowing down scanning. Nothing loads until "Find a table" is opened.

## Approaches
1. **One shared map with an edit mode and a view mode, plus a pop-up built on the browser's `<dialog>` (picked).** The scanner gets a small read-only data feed and keeps the last copy for when the Wi-Fi drops.
2. A map for admins, and only a search list for volunteers. Less to build, but volunteers can't point to where the table is.
3. Let scanner accounts open the Desk's view-only map. Ruled out: it would open admin pages to scanner accounts.

## Decisions
- **Shared map:** `SeatingPlan.tsx` is split into:
  - a map that draws the tables and the stage, used everywhere, with editing only when an `editable` flag is on;
  - the table pop-up (edit and view variants);
  - the search box.
  The Seating page uses them with editing on. The Desk and the scanner use them with editing off.
- **Pop-up:** a native `<dialog>` opened with `showModal()`, so Esc, focus trapping and screen readers come from the browser. It closes with a ✕ button, Esc, or a click on the backdrop.
- **The scanner's data:** `GET /api/seating?event=…` returns `{ tables, guests: [{ ticket, name, tableId }] }`, with named tickets only. It's open to any signed-in staff and works like `/api/count`: 401 when signed out, 404 for an unknown event. It loads when "Find a table" opens.
  - *(My call)* The last answer is kept on the phone (localStorage, one copy per event). When the request fails, the saved copy is shown with "Saved copy, may be out of date". With no copy, it says "Can't load the map. Check the connection and try again."
- **The Desk:** the map and search go on the Desk page, using the event data already loaded there. No new request.
  - *(My call)* A "Seating" section sits below "Find a guest". It's hidden when the event has no tables.
- **Search results:** up to 8 results, matching name (any case) or ticket number. The ticket-number rules already used by the Desk search apply here too.
  - *(My call)* Picking a result highlights its table for a few seconds and opens the pop-up. If the guest has no table, the result says "Not seated yet" and nothing opens.
- **Phones:** the scanner's "Find a table" fills the screen. *(Changed by the user, 2026-12-07)* The whole room fits the phone's width with no sideways scrolling; tables and labels get smaller on a narrow map so everything is visible at once.

## Left to the builder
- Exact look of the pop-up, the search results and the highlight, following the app's styles.
- Where the "Find a table" button sits on the scanner screen, as long as it doesn't crowd the scan button.
- Wording on screen (plain and short).

## Addendum: rotating long tables (user request, 2026-12-07)
- A long table can be rotated. The table pop-up on the Seating page has a **Rotate** button. Each press turns it 45°: 0 → 45 → 90 → 135 → 0.
- Stored on the table as `angle` (0, 45, 90 or 135; missing means 0) in the existing `events.tables` list. No schema change.
- Only the table's shape turns. Its name and count stay upright. Round tables and the stage have no angle.
- The Desk and scanner maps draw the same angle.

## Addendum: names-only pop-up and a restructured side panel (user feedback, 2026-12-07)
- On the **Seating page** the table pop-up shows only the table name, how full it is (`8/10`), and the names seated there, each with its ticket number. It has no fields or buttons other than Close. It's the same as the view-only pop-up.
- The **side panel comes back** for the selected table (clicking a table selects it and opens the pop-up; closing the pop-up leaves the panel on that table). Its structure, top to bottom:
  1. A header with "Table {name}" and its count `8/10`, red when over.
  2. **Guests**: the seated list with ✕ to remove, then "Add guest" search (empty search lists not-seated guests).
  3. **Table settings**: Name and Seats side by side, then Shape (Round | Long) and **Rotate** (long tables only).
  4. Divider, then a quiet "Delete table" text button (confirms first).
- With no table selected, the panel shows "Click a table to see who sits there." and "N of M seated".
- On a laptop the panel stays in view (sticky) while the page scrolls. On a phone it sits below the map. "Not seated yet" stays below the panel.
- A stage selected shows: "Stage", a one-line explanation, and "Delete stage".
