# Raffle: draw a winner from the checked-in tickets

Built on branch `raffle`. Mockup (throwaway, outside the repo): `raffle-mockup.html`, shown to the user 2026-12-09.

## Why
At the event, prizes are raffled by ticket number. Today someone would draw a number by hand and look it up. The user wants the system to pick a winner at random and show it on a projector with a spinning-reels animation, so the room sees the draw happen.

## Goals
- **Draw a winner.** An admin presses Draw. The server picks one ticket at random from the event's tickets that have **checked in** and **haven't won yet**. Each winner leaves the draw, so nobody wins twice.
- **Show the spin on a separate display page.** A full-screen page for the projector shows only the draw: one reel per character of the ticket number, spinning and stopping left to right, then the winner.
- **Name on screen is optional.** A switch on the admin page, "Show the winner's name on screen". On: the display shows the number and the person's name. Off: the number and "Ticket 0057" only. The switch's value is saved with each draw.
- **Admin page works on a phone and a laptop.** The person drawing may be on a phone while the projector runs from a laptop, or both on the same laptop.
- **Winners list** on the admin page: ticket number, name, time drawn, newest first.

- **Undo, Redraw, Remove** (user's choice, 2026-12-09):
  - *Undo last draw*: takes back the winner on screen; their ticket goes back in the draw.
  - *Redraw* (per winner): their ticket goes back in the draw and a new winner is drawn at once.
  - *Remove* (per winner): takes them out of the raffle; they can't be drawn again. The list keeps them, struck through.
  - Each asks for confirmation. After Undo or Remove the display goes back to "Next draw coming up".
- *(My call)* Phones reach Raffle from a button on the Desk; computers have it in the sidebar. The phone tab bar has no room for an eighth tab.

## Non-goals
- Prizes (names, which prize goes to which winner).
- Drawing from tickets that didn't check in.
- A page for guests.

## Anti-goals
- A draw that could be rigged from a phone or browser. The pick happens in the database, never in the browser.
- The same ticket winning twice, even if two admins press Draw at the same moment.
- A refresh of the display page re-spinning an old winner in front of the room.

## Approaches
1. **Save each draw in the database; the display page checks for a new one about once a second (picked).** Matches how the Desk already polls `/api/dashboard`. Winners survive a closed browser. Cost: up to ~1 s before the spin starts.
2. Supabase Realtime push. Instant, but nothing in the app uses Realtime yet and it must be switched on in Supabase. The second saved doesn't matter next to a multi-second spin.
3. Same-laptop only (two windows talking directly). Ruled out: the draw can come from a phone.

## Decisions
- **Inside Q-Pass, not a separate app** (user's choice): it needs the tickets, check-ins and admin sign-in Q-Pass already has.
- **Two pages:**
  - `/admin/raffle`: the admin page, inside the admin layout, with a "Raffle" item in the sidebar / bottom menu. Admins only (`requireStaff('admin')`). Uses the same event picking as the Desk (`?event=`, else the first open event).
  - `/raffle?event=…`: the display page, **outside** the admin layout (no header, no sidebar, no menu), full screen. Admins only too; it's opened on a signed-in laptop. The admin page has an "Open display screen" button that opens it in a new tab/window.
- **Database** (`supabase/schema.sql`; the user runs it in the SQL Editor):
  - Table `raffle_winners`: `id bigserial primary key`, `event`, `ticket`, `show_name boolean`, `drawn_at timestamptz default now()`, `drawn_by text`. `unique (event, ticket)`. Foreign key `(event, ticket)` → `tickets` with `on delete cascade`. Grants to `service_role` like the other tables.
  - Function `raffle_draw(p_event, p_show_name, p_staff_name)`: picks a random ticket where `checked_in_at is not null` and not already in `raffle_winners`, inserts it, returns `{ ticket, name }`; returns null when nobody is left. The unique constraint stops a double win if two draws race.
- **API:** `GET /api/raffle?event=…` returns the winners (newest first: id, ticket, name, show_name, drawn_at) and how many tickets are still in the draw. `POST` to draw (or a server action, whichever fits the codebase's pattern; builder's call). Admin only, 401 otherwise, 404 for an unknown event, like `/api/dashboard`.
- **Display page behaviour:**
  - Polls `GET /api/raffle` about once a second while visible.
  - On first load it shows the latest winner already stopped (no spin). It spins only for a winner whose id is newer than what it had at load.
  - A winner whose ticket has no name shows "Ticket 0057" even when the switch was on.
  - Before any draw: dimmed reels and "Next draw coming up".
- **Admin page behaviour:** shows the count left in the draw, the name switch, Draw, Open display screen, and the winners list. While a spin is running (about 5 s) its Draw button is disabled and says "Drawing…". When nobody is left: "Everyone in the draw has won" and Draw is off.
- **Look** (from the approved mockup): the app's own tokens and font. Display: dark slate background, one reel per character, each reel turns lime as it stops, the name fades in under the number with a short gold underline. Phone: Draw button full width and pinned to the bottom of the screen; an "On the screen now" card at the top shows the last winner.

- **Who's in the draw:** every checked-in ticket of the event, named or not (the user's rule: checked in and not won yet).
- **Ticket numbers** follow the schema's format: 4 to 9 digits, optionally after one category letter (`0057`, `A0057`, `K12345`). One reel per digit.

### My calls (please check)
- Ticket numbers with a category letter (`A0057`): the letter is a fixed tile, only the digits spin.
- A win stands if that guest's check-in is undone later; the draw was fair when it ran.
- The server refuses a new draw within 6 s of the last one ("The last draw is still showing"), so two admins pressing at once can't make the spins collide.
- If the display page's sign-in runs out, it shows "Signed out. Sign in again on this laptop." with a link to sign in, instead of failing silently.
- The raffle works whether the event is open or closed (raffles often happen after the door closes).
- Spin length about 5 s in total; with "reduce motion" turned on in the device, it skips straight to the result.
- If a ticket is later deleted, its win is deleted with it (cascade).

## Left to the builder
- Component split, file names, poll interval within ~1 s, the exact easing of the reels.
- Tests: the draw function's rules (only checked-in, never twice, empty pool) get a test; the display's "don't re-spin on load" rule gets a test.
