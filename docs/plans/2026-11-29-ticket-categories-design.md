# Ticket categories (Adults / Kids) — design

## Why

TAC 50th Thanksgiving 2027 (Jan 3, 2027) hands out two kinds of tickets: **Adults 0001–1000** and **Kids 0001–0300**. Today an event has one number range, and a ticket is identified only by event + number (`Thanksgiving-0001`). So adult 0001 and kids 0001 would be the same ticket. The owner wants the two kept separate, with each number carrying its category letter: **A-0001** and **K-0001**.

## Goals

- An event can have **categories**. Each one has a name, a single letter, and its own number range (Adults · A · 1–1000, Kids · K · 1–300).
- Tickets in a category are numbered `<letter>-<4 digits>`: `A-0001`, `K-0300`. That exact text is shown everywhere, printed under the QR code, and stored.
- Scanners keep using one event. Scanning any adult or kids ticket just works.
- The desk shows a count for each category next to the totals: "Adults 412 / 1000 · Kids 87 / 300".
- The existing event (now plain tickets 0001–1000, 59 named, 53 checked in) can be switched to categories without losing names or check-ins.
- The UI says **"category"** everywhere, never "type".

## Non-goals

- Changing or removing a category, or changing its range, after it's created. You can only add categories.
- Prices, seat sections, or anything per-category beyond the name, letter and range.
- Clearing test check-ins (possible follow-up).

## Anti-goals

- Events without categories must behave exactly as they do today: plain `0057`, the same QR codes, the same typing.
- A door volunteer must never need to choose a category before scanning.

## Approaches considered

1. **Categories inside one event, with a letter prefix on the ticket number.** ← chosen. One event and one scanner, separate numbers, and counts for each category.
2. **Two events (Thanksgiving Adults / Thanksgiving Kids).** No code needed, but each scanner phone is locked to one event, so the other event's tickets show "wrong event", and the counts are split across two screens.
3. **One event, kids numbered 1001–1300.** No code needed, but kids tickets don't start at 0001 and nothing can count them separately.

## Design

### Data

- **Ticket id:** either `\d{4}` (an event without categories, as today) or `[A-Z]-\d{4}`. One shared helper validates and normalizes it, replacing the `\d{4}` checks in `qr.ts`, `groups.ts`, `schema.sql` (`tickets.ticket` check) and `apps-script/Code.gs` (`pad`).
- **Event:** gets `categories: { name: string; letter: string; from: string; to: string }[]`. An empty list means a plain event. `ticketFrom`/`ticketTo` stay for plain events. For an event with categories, the builder decides what goes in them, and the UI must not show them for such events.
  - Supabase: a `categories jsonb not null default '[]'` column on `events`, added in `schema.sql` (safe to re-run).
  - Google Sheet: a new `Categories` column (H) on the Events tab, holding JSON.
- **Rules:** each letter is A–Z and unique within the event. Names are 1–20 characters. Each range runs from 1 to 9999, first ≤ last. Ranges in different categories may overlap; that's the point.

### Creating and converting events (Events page)

- **New event form:** "Ticket numbers" stays the default (one plain range). A "+ Add category" link switches the form to a list of category rows (name, letter, from, to), each showing its ticket count. The letter defaults to the first letter of the name. It shows the total for the event.
- **Existing event, "Edit event" panel:** a "Ticket categories" section.
  - **Plain event:** "Split into categories" first asks for a name and letter for the tickets it already has (e.g. Adults · A). Those tickets are **renamed** `0001 → A-0001`, keeping their name, info, notes and check-in. Then it asks for the new category (Kids · K · 1–300), whose tickets are created.
  - **Event that already has categories:** "+ Add category" creates the new category's tickets.
  - Show a plain warning before converting: QR codes downloaded before the change stop working, so download them again.
- Event cards list the categories ("Adults A-0001–A-1000 · Kids K-0001–K-0300") instead of the single range.

### Scanning

- **QR payload:** stays `<event>-<ticket>`, e.g. `TAC 50th Thanksgiving 2027-K-0001`. The parser must handle the extra dash. An event name could itself end in `-X`, so when a payload can be split two ways, the split whose event matches the scanner's current event wins.
- **Typed entry:** accepts `A57`, `a57`, `A-57`, `a-0057` and `A 57`, all meaning `A-0057`. On an event with categories, a bare number gets "Add the letter: A-57 or K-57", using that event's letters. The placeholder shows a real example from the event (`A-0057`), and the input is no longer numeric-only.
- **Result card:** shows the category name with the ticket, e.g. "K-0012 · Kids", so the door can see it's a kids ticket.

### QR codes page

- For an event with categories: one section per category, each with its own search, "download all" zip (`<event>-Kids.zip`) and pager. The caption under each code is `K-0001 · Kids`, and the file is named `K-0001.png`.

### Desk and ticket list

- **Desk:** per-category arrived/total next to the existing totals. They're worked out from the ticket list at first load (as `arrivalCounts` does now, so nothing shifts) and refreshed by the dashboard poll.
- **Tickets page:** a category filter (All / Adults / Kids) when the event has categories. The Give tickets box accepts `A-12, K-5`, `K10-14` and `K-10–K-14`. Within one run the letter must not change.
- **CSV export:** adds a Category column for events with categories.

### Both stores

Every change goes into both `store-supabase.ts` and `store-sheets.ts`. `store.ts` already makes their types match. The Apps Script `pad` must leave `A-0001` untouched.

### Converting safely (my calls)

- The live event is in **Supabase**. In Supabase, the rename runs as **one database function (one transaction)**, so a scan can't land halfway through. In the Sheet store, it's one column write, with a note in the UI saying to convert before the event, not during it.
- **No adult tickets have been printed yet** (owner confirmed), so old `0057`-style codes don't need to keep working after the conversion. No fallback.
- **Old Log rows are left as they are** (`0057`). They're history, and the recent feed ages them out quickly.

## Left to the builder

- What `ticketFrom`/`ticketTo` hold for an event with categories.
- How the dashboard RPC returns per-category counts (e.g. group by the letter before the dash).
- Exact layout of the category rows and the per-category QR sections, following the existing styles.
- How the Sheets store renames column A when converting (rewrite the column in one write).
