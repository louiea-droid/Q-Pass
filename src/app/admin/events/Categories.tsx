'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { addCategoryAction } from '../../actions'
import { categoryProblem } from '@/lib/categories'
import { normalizeTicket } from '@/lib/qr'
import type { Category, EventInfo } from '@/lib/types'
import { toast } from '../../toast'

const input =
  'h-10 w-full rounded-lg border border-line-strong bg-paper px-3 text-[15px] font-medium text-ink focus:border-primary focus:outline-none'
const small = 'flex flex-col gap-1 text-xs font-semibold text-muted'
const secondary = 'flex h-10 items-center rounded-lg border border-line-strong px-3.5 text-[15px] font-semibold transition-colors duration-200 hover:bg-soft disabled:opacity-60'
const primary = 'flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-[15px] font-bold text-primary-ink transition-colors duration-200 hover:bg-primary-hover disabled:opacity-60'

/** A category being typed. The letter follows the name's first letter until someone edits it. */
export type DraftCategory = Category & { letterEdited?: boolean }

export const emptyDraft = (): DraftCategory => ({ name: '', letter: '', from: '', to: '' })

const asCategory = (d: DraftCategory): Category => ({ name: d.name.trim(), letter: d.letter.trim().toUpperCase(), from: d.from.trim(), to: d.to.trim() })

/** What's wrong with each draft (checked against the ones above it, and `before`), or '' when it's fine or still empty. */
export function draftProblems(drafts: DraftCategory[], before: Category[] = []): string[] {
  const done: Category[] = [...before]
  return drafts.map((d) => {
    const c = asCategory(d)
    if (!c.name && !c.letter && !c.from && !c.to) return ''
    const p = categoryProblem(done, c)
    done.push(c)
    return p ?? ''
  })
}

export const draftCount = (d: DraftCategory) => {
  const from = normalizeTicket(d.from), to = normalizeTicket(d.to)
  return from && to && Number(to) >= Number(from) ? Number(to) - Number(from) + 1 : 0
}

export const draftsToCategories = (drafts: DraftCategory[]) => drafts.map(asCategory)

/** One row: Name, Letter, From, To (or just Name and Letter for tickets that already exist). */
export function CategoryRow({
  value,
  onChange,
  problem,
  numbers = true,
  onRemove,
}: {
  value: DraftCategory
  onChange: (d: DraftCategory) => void
  problem?: string
  numbers?: boolean
  onRemove?: () => void
}) {
  const count = draftCount(value)
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-end gap-2">
        <label className={`${small} min-w-32 flex-1`}>
          Name
          <input
            value={value.name}
            maxLength={20}
            onChange={(e) => {
              const name = e.target.value
              onChange({ ...value, name, letter: value.letterEdited ? value.letter : name.trim().charAt(0).toUpperCase() })
            }}
            className={input}
          />
        </label>
        <label className={`${small} w-16`}>
          Letter
          <input
            value={value.letter}
            maxLength={1}
            autoCapitalize="characters"
            onChange={(e) => onChange({ ...value, letter: e.target.value.toUpperCase(), letterEdited: true })}
            className={`${input} text-center font-bold`}
          />
        </label>
        {numbers && (
          <>
            <label className={`${small} w-24`}>
              From
              <input inputMode="numeric" value={value.from} placeholder="1" onChange={(e) => onChange({ ...value, from: e.target.value })} className={`${input} tabular-nums`} />
            </label>
            <label className={`${small} w-24`}>
              To
              <input inputMode="numeric" value={value.to} placeholder="300" onChange={(e) => onChange({ ...value, to: e.target.value })} className={`${input} tabular-nums`} />
            </label>
          </>
        )}
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ticket type ${value.name}`.trim()}
            className="flex size-10 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>
      <p aria-live="polite" className={`text-xs ${problem ? 'font-semibold text-bad-text' : 'text-muted'}`}>
        {problem ||
          (numbers && count > 0 && value.letter
            ? `${count.toLocaleString('en')} tickets, ${value.letter}${normalizeTicket(value.from)} to ${value.letter}${normalizeTicket(value.to)}.`
            : ' ')}
      </p>
    </div>
  )
}

/**
 * The "Ticket types" dialog on an event's page. A plain event is split: its tickets get a name and letter
 * (0001 → A0001) and a new category is added. An event with categories just gets one more.
 */
export function CategoriesDialog({ id, event }: { id: string; event: EventInfo }) {
  const router = useRouter()
  const plain = event.categories.length === 0
  const [existing, setExisting] = useState<DraftCategory>(emptyDraft)
  const [added, setAdded] = useState<DraftCategory>(emptyDraft)
  const [error, setError] = useState('')
  const [pending, start] = useTransition()

  const before = plain ? [] : event.categories
  const existingCat = { ...asCategory(existing), from: event.ticketFrom, to: event.ticketTo }
  // Only once something is typed: an untouched row shouldn't start out red.
  const touched = !!(existing.name.trim() || existing.letter.trim())
  const [existingProblem] = plain && touched ? draftProblems([{ ...existing, from: event.ticketFrom, to: event.ticketTo }]) : ['']
  const [addedProblem] = draftProblems([added], plain ? [existingCat] : before)

  const submit = () => {
    if (plain && (!existing.name.trim() || !existing.letter.trim())) return setError('Name the tickets this event already has, and give them a letter.')
    if (!added.name.trim() || !added.letter.trim() || !added.from.trim() || !added.to.trim()) return setError('Fill in the new ticket type: name, letter, first and last number.')
    if (existingProblem || addedProblem) return setError(existingProblem || addedProblem)
    start(async () => {
      setError('')
      const r = await addCategoryAction(event.name, asCategory(added), plain ? { name: existingCat.name, letter: existingCat.letter } : undefined).catch(() => ({
        error: 'Couldn’t save. Check the connection and try again.',
      }))
      if (r.error) return setError(r.error)
      toast(plain ? `Split into ${existingCat.name} and ${asCategory(added).name}. Download the QR codes again.` : `Added ${asCategory(added).name}. Get its QR codes on the QR codes page.`)
      document.getElementById(id)?.hidePopover()
      router.refresh()
    })
  }

  return (
    <div
      id={id}
      popover="auto"
      role="dialog"
      aria-labelledby={`${id}-title`}
      onToggle={(e) => {
        if (e.newState !== 'open') return
        setExisting(emptyDraft())
        setAdded(emptyDraft())
        setError('')
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-5 text-ink shadow-2xl backdrop:bg-black/50"
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(ev) => {
          ev.preventDefault()
          submit()
        }}
      >
        <div className="flex flex-col gap-0.5">
          <h2 id={`${id}-title`} className="text-lg font-extrabold">
            {plain ? 'Split into ticket types' : 'Ticket types'}
          </h2>
          <p className="text-sm text-muted">
            {plain
              ? 'Give each kind of ticket its own letter and numbers, like Adults A0001 and Kids K0001.'
              : 'Each ticket type has its own letter and numbers. Ticket types can be added, not changed.'}
          </p>
        </div>

        {plain ? (
          <fieldset className="flex flex-col gap-2 rounded-xl bg-soft p-3">
            <legend className="float-left mb-1 text-sm font-bold">
              Tickets you already have ({event.ticketFrom} to {event.ticketTo})
            </legend>
            <div className="clear-both">
              <CategoryRow value={existing} onChange={setExisting} problem={existingProblem} numbers={false} />
            </div>
          </fieldset>
        ) : (
          <ul className="flex flex-col gap-1 rounded-xl bg-soft p-3 text-sm">
            {event.categories.map((c) => (
              <li key={c.letter}>
                <strong>{c.name}</strong>{' '}
                <span className="text-muted tabular-nums">
                  {c.letter}{c.from} to {c.letter}{c.to}
                </span>
              </li>
            ))}
          </ul>
        )}

        <fieldset className="flex flex-col gap-2 rounded-xl bg-soft p-3">
          <legend className="float-left mb-1 text-sm font-bold">New ticket type</legend>
          <div className="clear-both">
            <CategoryRow value={added} onChange={setAdded} problem={addedProblem} />
          </div>
        </fieldset>

        {plain && (
          <p className="rounded-xl bg-note p-3 text-sm text-note-ink">
            Names and check-ins stay. QR codes you downloaded before this stop working, so download them again after splitting. Do this before
            the event, not while people are scanning.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
          {error && (
            <p role="alert" className="mr-auto text-sm font-semibold text-bad-text">
              {error}
            </p>
          )}
          <button type="button" popoverTarget={id} popoverTargetAction="hide" className={secondary}>
            Cancel
          </button>
          <button disabled={pending} className={primary}>
            {pending ? 'Saving…' : plain ? 'Split into ticket types' : 'Add ticket type'}
          </button>
        </div>
      </form>
    </div>
  )
}
