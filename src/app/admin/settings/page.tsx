import { requireStaff } from '@/lib/guard'
import { cachedSettings } from '@/lib/store'
import { DEFAULT_THEME } from '@/lib/theme'
import AppSettingsForm from './AppSettingsForm'
import ThemeSettings from './ThemeSettings'

export const metadata = { title: 'Settings Â· Q-Pass' }

/** Every admin: door and raffle settings. Super admin only: the theme and the Look section. Opened from the name card (sidebar) or the gear (phone header). */
export default async function SettingsPage() {
  const staff = await requireStaff('admin')
  const { theme, app } = await cachedSettings()
  return (
    <section className="flex max-w-3xl flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold">Settings</h1>
        <p className="text-sm text-muted">Changes here apply to everyone: every admin screen, door phone and raffle display.</p>
      </div>
      {staff.owner && <ThemeSettings saved={theme ?? DEFAULT_THEME} />}
      <AppSettingsForm saved={app} owner={!!staff.owner} />
    </section>
  )
}
