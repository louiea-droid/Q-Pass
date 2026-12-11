import Link from 'next/link'
import HelpButton from '../HelpButton'
import Logo from '../Logo'
import { AppName } from '../SettingsProvider'
import SignOutButton from '../SignOutButton'
import ThemeToggle from '../ThemeToggle'
import type { Staff } from '@/lib/types'
import AdminNav from './AdminNav'

/** The admin header on phones and tablets: logo, light/dark switch and Sign out, with the menu as a floating bar (AdminNav).
 *  Computers get AdminSidebar instead. */
export default function AdminHeader({ staff }: { staff: Staff }) {
  return (
    // Sticky: logo, Help, theme and Sign out stay in reach while the page scrolls under them.
    <header className="no-print sticky top-0 z-30 border-b border-line bg-surface/95 lg:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-4 py-2.5 sm:px-6">
        <span className="flex items-center gap-3 text-xl font-extrabold text-primary">
          <Logo size={40} />
          <AppName />
        </span>
        {/* The menu is a floating bar at the bottom (AdminNav), so this stays one slim row.
            No blur on the header: it would pin that fixed bar to the header instead of the screen. */}
        <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-3">
          <HelpButton admin />
          <ThemeToggle />
          <Link
            href="/admin/settings"
            title="Settings"
            className="grid size-10 shrink-0 place-items-center rounded-full border border-line-strong bg-surface text-muted transition-colors duration-200 hover:bg-soft hover:text-ink"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            <span className="sr-only">Settings</span>
          </Link>
          <span className="hidden truncate text-sm text-muted sm:inline">{staff.name}, {staff.owner ? 'super admin' : 'admin'}</span>
          <SignOutButton className="h-10 shrink-0 rounded-full border border-line-strong px-3.5 text-sm font-semibold transition-colors duration-200 hover:bg-soft" />
        </div>
        <AdminNav owner={staff.owner} />
      </div>
    </header>
  )
}
