import HelpButton from '../HelpButton'
import Logo from '../Logo'
import SignOutButton from '../SignOutButton'
import ThemeToggle from '../ThemeToggle'
import type { Staff } from '@/lib/types'
import { SideNav } from './AdminNav'
import SidebarToggle from './SidebarToggle'

/** Computers only: the admin menu down the left, with Help, theme, who's signed in and Sign out at the bottom.
 *  Used by the admin layout and, for admins, the scanner. Collapses to icons (SidebarToggle). Phones use AdminHeader. */
export default function AdminSidebar({ staff }: { staff: Staff }) {
  return (
    // Slides between widths; the head script sets the saved width before paint, so it only animates on a click.
    // The inner box clips (overflow-x-hidden + nowrap: labels don't spill while the width changes); the aside
    // doesn't, so the collapse button can sit half over its right edge.
    <aside className="no-print sticky top-0 z-20 hidden h-dvh w-56 shrink-0 border-r border-line bg-surface whitespace-nowrap transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex collapsed:w-18">
      <span className="absolute top-6 -right-3 z-10">
        <SidebarToggle />
      </span>
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
      <span className="flex items-center gap-3 px-4 py-4 text-xl font-extrabold text-primary collapsed:justify-center collapsed:px-0">
        <Logo size={40} />
        <span className="collapsed:sr-only">Q-Pass</span>
      </span>

      {/* Scrolls on its own on short screens, so the footer stays in view. */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-1">
        <SideNav owner={staff.owner} />
      </div>

      <div className="flex flex-col gap-3 border-t border-line px-3 py-3 collapsed:items-center">
        <div className="flex items-center gap-2 collapsed:flex-col">
          <HelpButton admin />
          <ThemeToggle />
        </div>
        <span className="truncate px-1 text-sm text-muted collapsed:hidden">
          {staff.name}, {staff.owner ? 'super admin' : 'admin'}
        </span>
        <SignOutButton
          title="Sign out"
          className="flex h-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line-strong px-3.5 text-sm font-semibold transition-colors duration-200 hover:bg-soft collapsed:w-10 collapsed:px-0"
        >
          <svg className="hidden collapsed:block" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" />
          </svg>
          <span className="collapsed:sr-only">Sign out</span>
        </SignOutButton>
      </div>
      </div>
    </aside>
  )
}
