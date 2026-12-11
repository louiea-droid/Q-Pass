'use client'

import { createContext, use } from 'react'
import { DEFAULT_SETTINGS, appName, type AppSettings } from '@/lib/settings'

const Settings = createContext<AppSettings>(DEFAULT_SETTINGS)

/** The super admin's settings, handed to every client component from the root layout. */
export default function SettingsProvider({ value, children }: { value: AppSettings; children: React.ReactNode }) {
  return <Settings value={value}>{children}</Settings>
}

export const useSettings = () => use(Settings)

/** The app's name as shown in headers: the church's name from Settings, else Q-Pass. */
export function AppName() {
  return appName(useSettings())
}
