'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const svg = (d: React.ReactNode) => (
  <svg className="shrink-0" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
)

const NAV = [
  {
    href: '/admin',
    label: 'Desk',
    short: 'Desk',
    icon: svg(<><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>),
  },
  {
    href: '/admin/tickets',
    label: 'Tickets',
    short: 'Tickets',
    icon: svg(<><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" /><path d="M13 5v2M13 17v2M13 11v2" /></>),
  },
  {
    href: '/admin/qr',
    label: 'QR codes',
    short: 'QR codes',
    icon: svg(<><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" /></>),
  },
  {
    href: '/admin/seating',
    label: 'Floor plan',
    short: 'Floor plan',
    icon: svg(<><circle cx="12" cy="12" r="4" /><circle cx="12" cy="3.5" r="1.5" /><circle cx="12" cy="20.5" r="1.5" /><circle cx="3.5" cy="12" r="1.5" /><circle cx="20.5" cy="12" r="1.5" /></>),
  },
  {
    href: '/admin/events',
    label: 'Events',
    short: 'Events',
    icon: svg(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /></>),
  },
  {
    href: '/scan',
    label: 'Scanner',
    short: 'Scanner',
    icon: svg(<><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10" /></>),
  },
]

// Only the super admin sees Team (who has signed in; tidy the list).
const TEAM = {
  href: '/admin/team',
  label: 'Team',
  short: 'Team',
  icon: svg(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6" /></>),
}
const navFor = (owner?: boolean) => (owner ? [...NAV.slice(0, 5), TEAM, NAV[5]] : NAV)

const isCurrent = (path: string, href: string) => (href === '/admin' ? path === '/admin' : path.startsWith(href))

/** Phones and tablets: the floating TabBar at the bottom of the screen. Computers use SideNav in AdminSidebar. */
export default function AdminNav({ owner }: { owner?: boolean }) {
  return <TabBar owner={owner} className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 mx-auto max-w-lg shadow-[0_10px_30px_-8px_rgb(0_0_0/0.35)] lg:hidden" />
}

/** Computers: the menu down the admin sidebar. Collapsed, only the icons show; the name stays as tooltip and accessible name. */
export function SideNav({ owner }: { owner?: boolean }) {
  const path = usePathname()
  return (
    <nav aria-label="Admin" className="flex flex-col gap-1">
      {navFor(owner).map((n) => {
        const on = isCurrent(path, n.href)
        return (
          <Link
            key={n.href}
            href={n.href}
            title={n.label}
            aria-current={on ? 'page' : undefined}
            // px-[13px]: the icon stays put, centred in the collapsed 72px rail; only the label fades.
            className={`flex min-h-11 items-center gap-3 rounded-lg px-[13px] text-[15px] font-semibold transition-colors duration-200 ${
              on ? 'bg-accent text-accent-ink' : 'text-muted hover:bg-soft hover:text-ink'
            }`}
          >
            {n.icon}
            <span className="truncate transition-opacity duration-200 motion-reduce:transition-none collapsed:opacity-0">{n.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}

/** The admin pages as icon tabs (seven for the super admin). Floating on admin pages (phones and tablets); in the scanner footer for admins. */
export function TabBar({ className = '', owner }: { className?: string; owner?: boolean }) {
  const path = usePathname()
  const current = (href: string) => isCurrent(path, href)
  return (
    <nav aria-label="Admin" className={`grid ${owner ? 'grid-cols-7' : 'grid-cols-6'} gap-1 rounded-2xl border border-line-strong bg-surface/90 p-1.5 backdrop-blur-md ${className}`}>
      {navFor(owner).map((n) => {
        const on = current(n.href)
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={on ? 'page' : undefined}
            className={`flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-bold transition-colors duration-200 ${
              on ? 'bg-accent text-accent-ink' : 'text-muted hover:bg-soft hover:text-ink'
            }`}
          >
            {n.icon}
            <span className="whitespace-nowrap">{n.short}</span>
          </Link>
        )
      })}
    </nav>
  )
}
