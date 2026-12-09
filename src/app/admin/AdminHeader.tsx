import HelpButton from '../HelpButton'
import Logo from '../Logo'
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
          Q-Pass
        </span>
        {/* The menu is a floating bar at the bottom (AdminNav), so this stays one slim row.
            No blur on the header: it would pin that fixed bar to the header instead of the screen. */}
        <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-3">
          <HelpButton admin />
          <ThemeToggle />
          <span className="hidden truncate text-sm text-muted sm:inline">{staff.name}, {staff.owner ? 'super admin' : 'admin'}</span>
          <SignOutButton className="h-10 shrink-0 rounded-full border border-line-strong px-3.5 text-sm font-semibold transition-colors duration-200 hover:bg-soft" />
        </div>
        <AdminNav owner={staff.owner} />
      </div>
    </header>
  )
}
