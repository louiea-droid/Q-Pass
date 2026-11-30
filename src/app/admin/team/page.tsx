import { redirect } from 'next/navigation'
import { requireStaff } from '@/lib/guard'
import { listTeam } from '@/lib/store'
import TeamList from './TeamList'

/** Super admin only: everyone who has signed in or scanned, to tidy the list. */
export default async function TeamPage() {
  const staff = await requireStaff('admin')
  if (!staff.owner) redirect('/denied')
  const team = await listTeam().catch(() => null)
  return (
    <section className="flex max-w-3xl flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-extrabold">Team</h1>
        <p className="text-sm text-muted">
          Everyone who has signed in or scanned. Removing someone takes them off this list and the Desk, and signs them out. Their check-ins
          still count. If they sign in again, they’re back.
        </p>
      </div>
      {team ? (
        <TeamList team={team} me={staff.name} />
      ) : (
        <p role="alert" className="rounded-xl bg-note p-3 text-sm text-note-ink">
          The Team list isn’t set up yet. Run supabase/schema.sql in the Supabase SQL Editor, then reload this page.
        </p>
      )}
    </section>
  )
}
