'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { removePersonAction } from '../../actions'
import { confirmDialog } from '../../confirm'
import { toast } from '../../toast'
import { personKey } from '@/lib/team'
import type { TeamMember } from '@/lib/store-supabase'

const when = (iso: string) =>
  iso ? new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Not yet'

export default function TeamList({ team, me }: { team: TeamMember[]; me: string }) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, start] = useTransition()

  async function remove(m: TeamMember) {
    const ok = await confirmDialog({
      title: `Remove ${m.name}?`,
      message: 'They leave this list and the Desk, and are signed out. Their check-ins still count. They can sign in again.',
      action: 'Remove',
    })
    if (!ok) return
    start(async () => {
      setError('')
      const r = await removePersonAction(m.name).catch(() => ({ error: 'Couldn’t remove. Try again.' }))
      if (r.error) return setError(r.error)
      toast(`Removed ${m.name}.`)
      router.refresh()
    })
  }

  if (!team.length) return <p className="text-sm text-muted">Nobody has signed in yet.</p>
  return (
    <div className="flex flex-col gap-2">
      {error && (
        <p role="alert" className="text-sm font-semibold text-bad-text">
          {error}
        </p>
      )}
      <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
        {team.map((m) => {
          const self = personKey(m.name) === personKey(me)
          return (
            <li key={personKey(m.name)} className="flex items-center gap-3 px-4 py-3">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold">
                  {m.name}
                  {self && <span className="font-normal text-muted"> (you)</span>}
                </span>
                <span className="text-sm text-muted">
                  {m.role === 'admin' ? 'Admin' : m.role === 'scanner' ? 'Scanner' : 'Scanned before the Team list began'} · last active {when(m.lastActive)}
                </span>
              </div>
              {!self && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => remove(m)}
                  className="h-9 shrink-0 rounded-lg border border-line-strong px-3 text-sm font-semibold text-bad-text hover:bg-soft disabled:opacity-60"
                >
                  Remove
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
