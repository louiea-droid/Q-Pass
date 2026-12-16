'use client'

import Image from 'next/image'
import { useSettings } from './SettingsProvider'

/** The mark used on sign-in, in the admin header and while loading: the church's logo from Settings, else the Q-Pass
 *  icon (public/logo.png; it stays lime whatever theme Settings picks). */
export default function Logo({ size = 64 }: { size?: number }) {
  const { logo } = useSettings()
  if (logo)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a Storage address chosen at run time; next/image would need it configured
      <img src={logo.url} alt="" width={size} height={size} className="shrink-0 rounded-[28%] object-contain" style={{ width: size, height: size }} />
    )
  return <Image src="/logo.png" alt="" width={size} height={size} className="shrink-0" style={{ width: size, height: size }} />
}
