# Admin Sidebar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On computers (`lg`, 1024px and up), replace the admin top bar with a left sidebar that collapses to an icon strip, remembered per computer; phones and tablets unchanged.

**Architecture:** One server component, `AdminSidebar`, holds the logo, the menu (`SideNav`, client, from `AdminNav.tsx`) and the footer (Help, theme, name, Sign out, collapse button). It's rendered beside `<main>` in the admin layout and beside the scanner card on `/scan` for admins. Collapsed state is a `data-sidebar="collapsed"` attribute on `<html>`, set before first paint by the existing inline head script (same as `data-theme`), and styled with a Tailwind custom variant `collapsed:`. No React state.

**Tech Stack:** Next.js 16 (App Router), React 19, Tailwind 4, TypeScript, Vitest (node env, no DOM).

**Spec:** `docs/superpowers/specs/2026-12-07-admin-sidebar-design.md`

## Global Constraints

- Below `lg` nothing changes: phone header, `TabBar`, the scanner's phone bar, `pb-32` on `<main>`.
- No new pages, no reordering of the menu, no new menu icons: reuse `NAV` / `TEAM` / `navFor` in `AdminNav.tsx`.
- Current page highlight: `bg-accent text-accent-ink`; others `text-muted hover:bg-soft hover:text-ink`.
- Keep `aria-label="Admin"` on the `<nav>` and `aria-current="page"` on the current link.
- Expanded width `w-56` (14rem); collapsed `w-18` (4.5rem). Use existing tokens only: `bg-surface`, `border-line`, `text-muted`, `hover:bg-soft`.
- Storage key `localStorage.sidebar`, value `'collapsed'` or `'open'`; missing or unreadable → expanded.
- Sidebar gets `no-print`.
- Any width animation has `motion-reduce:transition-none`.
- Run `tsc`, lint and `vitest` from **PowerShell**, not Git Bash.

## Review Focus

1. **`localStorage` blocked** (private window, strict settings): sidebar shows expanded, the collapse button still toggles for the session, no console error. The head script and the toggle both wrap storage in `try`.
2. **Short laptop screens (1280×720, 1024×640):** all seven menu items plus the footer fit or the menu list scrolls on its own; the footer is never pushed off-screen.
3. **Printing Tickets or QR codes from a computer:** no sidebar on paper, content full width.
4. **Volunteer (scanner role) on a computer at `/scan`:** no sidebar, the card is centred and fits the screen height.
5. **Non-owner admin:** six items, no Team, in both expanded and collapsed sidebar.

These have no unit tests (Vitest runs in node with no DOM, and the project has no component tests). Each is a named check in Task 3.

---

### Task 1: Sidebar on admin pages

**Files:**
- Modify: `src/app/globals.css` (after `@import "tailwindcss";`)
- Modify: `src/app/layout.tsx:20` (inline head script)
- Create: `src/app/admin/SidebarToggle.tsx`
- Create: `src/app/admin/AdminSidebar.tsx`
- Modify: `src/app/admin/AdminNav.tsx:62-80` (desktop row → `SideNav`)
- Modify: `src/app/admin/AdminHeader.tsx`
- Modify: `src/app/admin/layout.tsx`
- Modify: `src/app/SignOutButton.tsx:8-16`

**Interfaces:**
- Produces: `export default function AdminSidebar({ staff }: { staff: Staff })` in `src/app/admin/AdminSidebar.tsx`. Renders an `<aside>` that is `hidden` below `lg`, so callers wrap it in an `lg:flex` row and need no breakpoint logic.
- Produces: Tailwind variant `collapsed:` (matches when `<html data-sidebar="collapsed">`).
- Produces: `export function SideNav({ owner }: { owner?: boolean })` in `AdminNav.tsx`.
- Produces: `SignOutButton` accepts optional `children?: React.ReactNode` (default `'Sign out'`) and `title?: string`.

- [ ] **Step 1: Add the variant** to `globals.css`:

```css
/* Collapsed admin sidebar: set on <html> by the head script in layout.tsx and by SidebarToggle. */
@custom-variant collapsed (&:where([data-sidebar=collapsed] *));
```

- [ ] **Step 2: Extend the head script** in `src/app/layout.tsx`. Prepend to the `__html` string, before the theme code:

```js
try{if(localStorage.getItem('sidebar')==='collapsed')document.documentElement.dataset.sidebar='collapsed'}catch(e){}
```

Update the JSX comment above it to mention the sidebar.

- [ ] **Step 3: Create `SidebarToggle.tsx`** (`'use client'`). Default export `SidebarToggle()`. Model it on `ThemeToggle.tsx`: `useSyncExternalStore` with a `MutationObserver` on `data-sidebar` (server snapshot `false`). On click, flip `document.documentElement.dataset.sidebar` between `'collapsed'` and deleting it, then `try { localStorage.setItem('sidebar', collapsed ? 'collapsed' : 'open') } catch {}`. Use `aria-expanded={!collapsed}` and `aria-label`/`title` set to `'Collapse menu'` / `'Expand menu'`. It's a `size-10` round button styled like `ThemeToggle`, with a chevron (`M15 18l-6-6 6-6`) that gets `collapsed:rotate-180`.

- [ ] **Step 4: Replace the desktop row in `AdminNav.tsx` with `SideNav`.** The default `AdminNav` now renders only the floating `TabBar` (update its doc comment). `SideNav` is a `<nav aria-label="Admin" className="flex flex-col gap-1">` over `navFor(owner)`. Each `Link` has `title={n.label}`, `aria-current`, and the same active and idle classes, plus `flex items-center gap-3 rounded-lg px-3 py-2 text-[15px] font-semibold collapsed:justify-center collapsed:px-0`. Its children are `{n.icon}<span className="truncate collapsed:sr-only">{n.label}</span>`. Pull the `current()` helper into one module-level `isCurrent(path, href)` used by both navs.

- [ ] **Step 5: Let `SignOutButton` take children** (`children = 'Sign out'`, `title`), and render them inside the `<button>`.

- [ ] **Step 6: Create `AdminSidebar.tsx`** (server component).
  - `<aside className="no-print sticky top-0 hidden h-dvh w-56 shrink-0 flex-col border-r border-line bg-surface transition-[width] duration-200 motion-reduce:transition-none lg:flex collapsed:w-18">`, top to bottom:
    1. Logo row: `<Logo size={40} />` plus `Q-Pass` (`text-xl font-extrabold text-primary`, label `collapsed:sr-only`).
    2. `<div className="min-h-0 flex-1 overflow-y-auto px-3">` containing `<SideNav owner={staff.owner} />`. This scrolls on its own (Review Focus 2).
    3. Footer, `border-t border-line px-3 py-3 flex flex-col gap-2`:
       - a row with `HelpButton admin` and `ThemeToggle` (`flex gap-2 collapsed:flex-col collapsed:items-center`);
       - name and role: `{staff.name}, {staff.owner ? 'super admin' : 'admin'}`, `truncate text-sm text-muted collapsed:hidden`;
       - `SignOutButton`, which is full width when expanded. Collapsed, it's a `size-10` icon button with `title="Sign out"`, the label in `<span className="collapsed:sr-only">`, and an exit icon (`M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3`) shown only when collapsed (`hidden collapsed:block`);
       - `SidebarToggle`.
  - The header comment says it's used by the admin layout and `/scan`.

- [ ] **Step 7: Hide the header on computers.** In `AdminHeader.tsx`, the `<header>` becomes `lg:hidden`. Drop the `lg:` classes that no longer apply (`lg:sticky lg:top-0 lg:backdrop-blur`, `lg:py-3`, `lg:order-last`), and update the doc comment to say it's for phones and tablets only. It still renders `<AdminNav owner={staff.owner} />` for the `TabBar`.

- [ ] **Step 8: Two-column layout.** `src/app/admin/layout.tsx` becomes:

```tsx
<>
  <AdminHeader staff={staff} />
  <div className="flex flex-1">
    <AdminSidebar staff={staff} />
    <main className="mx-auto flex w-full min-w-0 max-w-6xl flex-1 flex-col gap-5 px-4 pt-4 pb-32 sm:px-6 sm:pt-6 lg:pb-12">{children}</main>
  </div>
</>
```

- [ ] **Step 9: Verify** (PowerShell): `npx tsc --noEmit`, `npm run lint` and `npm test`. All three must pass, with the same test count as before.

- [ ] **Step 10: Commit**

```bash
git add src/app/globals.css src/app/layout.tsx src/app/SignOutButton.tsx src/app/admin/
git commit -m "feat(admin): sidebar on computers, collapses to icons and is remembered"
```

---

### Task 2: Scanner page and the offsets tied to the old top bar

**Files:**
- Modify: `src/app/scan/page.tsx:14-19`
- Modify: `src/app/scan/Scanner.tsx:359-364`
- Modify: `src/app/admin/tickets/TicketsTable.tsx:336-337`
- Modify: `src/app/admin/seating/SeatingPlan.tsx:150-151`

**Interfaces:**
- Consumes: `AdminSidebar({ staff })` from Task 1.

- [ ] **Step 1: Scanner page.** Replace the `hidden lg:block` `AdminHeader` wrapper with a row: `<div className="flex flex-1">{staff.role === 'admin' && <AdminSidebar staff={staff} />}<div className="min-w-0 flex-1"><Scanner … /></div></div>`. Remove the `AdminHeader` import and update the comment.

- [ ] **Step 2: Scanner card height.** With no top bar on computers, only its `lg:my-6` margins (3rem) remain. In both `calc(100dvh-7.5rem)` in `Scanner.tsx:364`, change `7.5rem` to `3rem`, and fix the comment on line 360.

- [ ] **Step 3: Tickets header.** In `TicketsTable.tsx:337`, drop `${wide ? '' : 'lg:top-[65px]'}` (it's always `top-0` now) and delete the comment on line 336. If `wide` is then unused in that file, remove it.

- [ ] **Step 4: Seating panel.** In `SeatingPlan.tsx:151`, change `lg:top-[81px] lg:max-h-[calc(100dvh-97px)]` to `lg:top-6 lg:max-h-[calc(100dvh-3rem)]`. Change the comment on line 150 to say it sticks 1.5rem from the top of the screen.

- [ ] **Step 5: Verify** (PowerShell): `npx tsc --noEmit`, `npm run lint` and `npm test` all pass.

- [ ] **Step 6: Commit**

```bash
git add src/app/scan/ src/app/admin/tickets/TicketsTable.tsx src/app/admin/seating/SeatingPlan.tsx
git commit -m "feat(admin): scanner gets the sidebar; Tickets and Seating stick to the new top"
```

---

### Task 3: Browser check

Use the `run` skill to start the app, then `webapp-testing` or Playwright, and sign in as an admin. Take a screenshot for each line. Any failure gets fixed in the task that owns it and is re-checked here.

- [ ] **Step 1: Widths 1024, 1280 and 1440, sidebar expanded.** On Desk, Tickets, Seating and Scanner:
  - the sidebar stays put while the page scrolls;
  - the Tickets table header sticks at the top, and at 1280 the table doesn't scroll sideways unless it did before (compare with `main`);
  - the Seating side panel sticks 1.5rem from the top, and tables can still be dragged at 1024;
  - the Scanner card fits the screen height.
- [ ] **Step 2: Same pages, collapsed.** The strip is about 72px wide. Each icon shows its name on hover, and Tab reaches every control in order.
- [ ] **Step 3: Remembered.** Collapse the sidebar, reload, and the page loads collapsed with no jump: run `performance.getEntriesByType('layout-shift')` after load and expect total shift ≈ 0. Expand it, reload, and it loads expanded.
- [ ] **Step 4: Review Focus checks.**
  1. Block storage, with Playwright `addInitScript` overriding `localStorage.getItem` to throw. Expect it to open expanded, the toggle still to work, and no console errors.
  2. At 1280×720 and 1024×640, the footer is visible, and the menu scrolls if needed.
  3. Print preview of Tickets (`emulateMedia({ media: 'print' })`): no sidebar.
  4. Signed in as a volunteer, `/scan` at 1280: no sidebar, and the card is centred.
  5. As a non-owner admin: no Team item, expanded or collapsed.
- [ ] **Step 5: Phone at 390px.** Desk, Tickets and Scanner look the same as on `main`: the top header, the floating `TabBar`, and no sidebar.
- [ ] **Step 6: Final check.** Use `superpowers:verification-before-completion`, then `superpowers:requesting-code-review` on the branch.
