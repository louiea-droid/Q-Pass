import Link from 'next/link'
import HelpButton from '../HelpButton'
import Logo from '../Logo'
import { AppName } from '../SettingsProvider'
import SignOutButton from '../SignOutButton'
import ThemeToggle from '../ThemeToggle'
import type { Staff } from '@/lib/types'
import { SideNav } from './AdminNav'
import SidebarToggle, { SidebarRail } from './SidebarToggle'

/** Computers only: the admin menu down the left, with Help, theme, who's signed in and Sign out at the bottom.
 *  Used by the admin layout and, for admins, the scanner. Collapses to icons (SidebarToggle). Phones use AdminHeader. */
export default function AdminSidebar({ staff }: { staff: Staff }) {
  const role = staff.owner ? 'Super admin' : 'Admin'
  const initial = staff.name.trim().charAt(0).toUpperCase() || '?'
  const who = `${staff.name}, ${role.toLowerCase()}`
  const card = 'flex items-center gap-2.5 overflow-hidden rounded-full bg-soft pr-3'
  const inner = (
    <>
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-sm font-extrabold text-accent-ink">
        {initial}
      </span>
      <span className="flex min-w-0 flex-col leading-tight transition-opacity duration-200 motion-reduce:transition-none collapsed:opacity-0">
        <span className="truncate text-sm font-bold">{staff.name}</span>
        <span className="truncate text-xs text-muted">{role}</span>
      </span>
    </>
  )
  return (
    // Slides between widths; the head script sets the saved width before paint, so it only animates on a click.
    // The inner box clips (overflow-x-hidden + nowrap: labels don't spill while the width changes); the aside
    // doesn't, so the collapse button can sit half over its right edge.
    <SidebarRail className="no-print sticky top-0 z-20 hidden h-dvh w-56 shrink-0 border-r border-line bg-surface whitespace-nowrap transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex collapsed:w-18 collapsed:cursor-pointer">
      <span className="absolute top-6 -right-3 z-10">
        <SidebarToggle />
      </span>
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
      <span className="flex items-center gap-3 px-4 py-4 text-xl font-extrabold text-primary">
        <Logo size={40} />
        <span className="transition-opacity duration-200 motion-reduce:transition-none collapsed:opacity-0"><AppName /></span>
      </span>

      {/* Scrolls on its own on short screens, so the footer stays in view. */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-1">
        <SideNav owner={staff.owner} />
      </div>

      {/* Nothing here moves when the menu collapses: px-4 keeps every 40px button centred in the 72px rail,
          the buttons wrap into a column as the width shrinks, and the name fades behind the clipped edge. */}
      <div className="flex flex-col gap-2.5 border-t border-line px-4 py-3">
        <div className="flex flex-wrap gap-2">
          <HelpButton admin />
          <ThemeToggle />
          <SignOutButton
            title="Sign out"
            className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border border-line-strong bg-surface text-muted transition-colors duration-200 hover:bg-soft hover:text-bad-text"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />
            </svg>
            <span className="sr-only">Sign out</span>
          </SignOutButton>
        </div>
        {/* The card opens Settings for every admin (the Look and theme parts are the super admin's only). */}
        <Link href="/admin/settings" title={`Settings · ${who}`} className={`${card} group/card transition-colors duration-200 hover:bg-line`}>
          {inner}
          {/* The gear says the card opens Settings; it fades with the name when the menu collapses. */}
          <svg
            className="ml-auto shrink-0 text-muted transition-[opacity,rotate] duration-300 group-hover/card:rotate-45 group-hover/card:text-ink motion-reduce:transition-none collapsed:opacity-0"
            width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </Link>
      </div>
      </div>
    </SidebarRail>
  )
}
