'use client'

import { useSettings } from './SettingsProvider'

/** The mark used on sign-in, in the admin header and while loading: the church's logo from Settings, else the Q-Pass
 *  scan frame in its fixed brand colors (it stays lime whatever theme Settings picks). */
export default function Logo({ size = 64 }: { size?: number }) {
  const { logo } = useSettings()
  if (logo)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a Storage address chosen at run time; next/image would need it configured
      <img src={logo.url} alt="" width={size} height={size} className="shrink-0 rounded-[28%] object-contain" style={{ width: size, height: size }} />
    )
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-[28%] bg-[#a8f06a]"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg width={size * 0.64} height={size * 0.64} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" shapeRendering="geometricPrecision" className="text-[#1b1c1f]">
        <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
        <rect x="7" y="7" width="4" height="4" rx="0.5" />
        <rect x="13" y="13" width="4" height="4" rx="0.5" />
        <path d="M13 7h4v4M7 13v4h4" />
      </svg>
    </span>
  )
}
