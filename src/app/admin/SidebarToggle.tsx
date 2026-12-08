'use client'

import { useSyncExternalStore } from 'react'

const isCollapsed = () => document.documentElement.dataset.sidebar === 'collapsed'
const subscribe = (onChange: () => void) => {
  const o = new MutationObserver(onChange)
  o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-sidebar'] })
  return () => o.disconnect()
}

/** Collapses the admin sidebar to icons and back; remembered on this device (applied before paint in layout.tsx). */
export default function SidebarToggle() {
  const collapsed = useSyncExternalStore(subscribe, isCollapsed, () => false)
  // One fixed name; aria-expanded says open or closed (a changing name too would be said twice).
  const label = 'Menu'
  return (
    <button
      type="button"
      onClick={() => {
        const next = !isCollapsed()
        if (next) document.documentElement.dataset.sidebar = 'collapsed'
        else delete document.documentElement.dataset.sidebar
        try {
          localStorage.setItem('sidebar', next ? 'collapsed' : 'open')
        } catch {}
      }}
      aria-expanded={!collapsed}
      aria-label={label}
      title={collapsed ? 'Expand menu' : 'Collapse menu'}
      className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-full border border-line-strong bg-surface text-muted shadow-sm transition-colors duration-200 hover:bg-soft hover:text-ink"
    >
      <svg className="transition-transform duration-200 motion-reduce:transition-none collapsed:rotate-180" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M15 18l-6-6 6-6" />
      </svg>
    </button>
  )
}
