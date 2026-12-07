# Admin sidebar (computers only)

**Status:** Draft, parked by the user on 2026-12-07 ("save this plan for later on"). Not approved yet. When it's picked up again:
1. confirm the approach below;
2. approve this doc;
3. write the implementation plan with superpowers:writing-plans.

## Intent

The user wants the admin menu down the side of the screen instead of across the top, on computers.

## Decided by the user

- **Computers only (`lg` and up).** The bottom icon bar on phones and tablets stays exactly as it is.

## Goals

- From `lg` up, every admin page has a sidebar on the left with the seven menu items: Desk, Tickets, QR codes, Seating, Events, Team (owner only) and Scanner. The current page is highlighted the way it is today (`bg-accent text-accent-ink`).
- The top bar goes away on computers. Its other contents move into the sidebar:
  - the logo with "Q-Pass" at the top;
  - Help, the light/dark switch, the person's name and role, and Sign out at the bottom.
- The sidebar stays in place while the page scrolls.

## Non-goals and anti-goals

- No change below `lg`. That covers the phone header, `TabBar`, the scanner's own phone bar, and the `pb-32` space left for the floating bar.
- No new pages, no reordering of the menu, no new icons. The ones already in `AdminNav.tsx` are reused.
- It must not crowd the wide pages. This would be a failure even if the sidebar works:
  - the Tickets table needing sideways scrolling on a 1280px screen, when it doesn't today;
  - the Seating room map getting too small to drag tables.

## What it touches

- `src/app/admin/AdminNav.tsx`: the desktop link row (`hidden lg:flex`) becomes the sidebar list. `TabBar` is unchanged.
- `src/app/admin/AdminHeader.tsx`: becomes `lg:hidden`. The sidebar holds its contents on computers.
- `src/app/admin/layout.tsx`: a two-column layout from `lg` up, with the sidebar beside `<main>`. `max-w-6xl` needs rethinking, because the sidebar uses some of that width.
- `src/app/scan/page.tsx`: on computers, admins get the admin header (`hidden lg:block`). The scanner gets the sidebar instead, so the menu matches on every page.
- **Offsets tied to the top bar's height:**
  - `src/app/admin/tickets/TicketsTable.tsx:337`: `lg:top-[65px]` becomes `lg:top-0`.
  - `src/app/admin/seating/SeatingPlan.tsx:151`: `lg:top-[81px]` and `lg:max-h-[calc(100dvh-97px)]` change to match the new layout.
- Printing: the sidebar needs `no-print`, like the header has today.

## Approaches

1. **Full sidebar, about 13–14rem wide, with icons and labels.** *Recommended.*
   - It's the easiest to read, it matches the labels on the current top bar, and it's the least code.
   - Cost: at 1024px, content gets about 800px, the same as a tablet today.
2. **A narrow strip with icons only, about 4.5rem wide, with a tooltip on each.**
   - It keeps almost all the width for Tickets and Seating.
   - Cost: the icons alone are harder to recognise for admins who rarely use the app. Help, the theme switch and Sign out also become icons only.
3. **A full sidebar that can collapse to the icon strip, remembered on this computer.**
   - It gives the best of both.
   - Cost: more code and one more control. Add it only if approach 1 feels tight in use.

**Recommendation:** approach 1. If Tickets or Seating feel cramped after real use, add the collapse from approach 3 later.

## Left to the builder

- The exact width, spacing and divider, using the existing tokens (`bg-surface`, `border-line`, `text-muted`, `hover:bg-soft`).
- Keyboard focus and `aria-current` work as they do today. Keep `aria-label="Admin"` on the `<nav>`.
- **Browser check** at 1024, 1280 and 1440 px on Desk, Tickets, Seating and Scanner:
  - the sidebar stays put while scrolling;
  - the Tickets header sticks to the top;
  - the Seating panel lines up;
  - at 390 px (phone), nothing has changed.
