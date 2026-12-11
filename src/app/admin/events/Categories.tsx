'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { addCategoryAction } from '../../actions'
import { categoryProblem, type TypeChange } from '@/lib/categories'
import { normalizeTicket } from '@/lib/qr'
import type { Category, EventInfo } from '@/lib/types'
import { toast } from '../../toast'

const input =
  'h-10 w-full rounded-lg border border-line-strong bg-paper px-3 text-[0.9375rem] font-medium text-ink focus:border-primary focus:outline-none'
const small = 'flex flex-col gap-1 text-xs font-semibold text-muted'
const secondary = 'flex h-10 items-center rounded-lg border border-line-strong px-3.5 text-[0.9375rem] font-semibold transition-colors duration-200 hover:bg-soft disabled:opacity-60'
const primary = 'flex h-10 items-center justify-center rounded-lg bg-accent px-4 text-[0.9375rem] font-bold text-accent-ink transition-colors duration-200 hover:bg-accent-hover disabled:opacity-60'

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

/** What's typed for one existing ticket type in Edit details. */
export type TypeEdit = { name: string; mode: 'add' | 'remove'; howMany: string; deleted?: boolean }

export const startEdits = (cats: Category[]): Record<string, TypeEdit> =>
  Object.fromEntries(cats.map((c) => [c.letter, { name: c.name, mode: 'add' as const, howMany: '' }]))

/** The typed edits as changes to save: only what differs. `null` when a "how many" isn't a whole number. */
export function typeChangesFrom(cats: Category[], edits: Record<string, TypeEdit>): TypeChange[] | null {
  const out: TypeChange[] = []
  for (const c of cats) {
    const e = edits[c.letter]
    if (!e) continue
    if (e.deleted) {
      out.push({ letter: c.letter, delete: true })
      continue
    }
    const typed = e.howMany.trim()
    if (typed && !/^\d{1,5}$/.test(typed)) return null
    const n = Number(typed || 0) * (e.mode === 'add' ? 1 : -1)
    const renamed = e.name.trim() !== c.name
    if (renamed || n) out.push({ letter: c.letter, ...(renamed && { name: e.name }), ...(n && { change: n }) })
  }
  return out
}

/**
 * Ticket types in Edit details: each type's name, its numbers, and Add/Remove tickets at the end of its range;
 * + Add ticket type for a new one. The letter can't change: printed QR codes carry it.
 */
export function TicketTypesEditor({
  cats,
  edits,
  onEdits,
  added,
  onAdded,
  problem,
}: {
  cats: Category[]
  edits: Record<string, TypeEdit>
  onEdits: (e: Record<string, TypeEdit>) => void
  added: DraftCategory | null
  onAdded: (d: DraftCategory | null) => void
  problem: string
}) {
  const set = (letter: string, e: Partial<TypeEdit>) => onEdits({ ...edits, [letter]: { ...edits[letter], ...e } })
  return (
    <fieldset className="flex flex-col gap-3 rounded-xl bg-soft p-3">
      <legend className="float-left mb-1 text-sm font-bold">Ticket types</legend>
      <ul className="clear-both flex flex-col gap-3">
        {cats.map((c) => {
          const e = edits[c.letter] ?? { name: c.name, mode: 'add', howMany: '' }
          const n = /^\d{1,5}$/.test(e.howMany.trim()) ? Number(e.howMany) : 0
          const last = Number(c.to)
          const pad = (v: number) => String(v).padStart(4, '0')
          // Marked for deleting: nothing happens until Save, and Undo brings it back.
          if (e.deleted)
            return (
              <li key={c.letter} aria-live="polite" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-bad/40 bg-bad/10 px-3 py-2.5">
                <span className="min-w-0 flex-[1_1_16rem] text-sm">
                  <strong>{c.name}</strong> will be deleted when you save, with tickets {c.letter}
                  {c.from} to {c.letter}
                  {c.to}. Printed {c.name} tickets will stop working, and if a new type uses the letter {c.letter}, old {c.letter} tickets will scan as
                  that type.
                </span>
                <button
                  type="button"
                  onClick={() => set(c.letter, { deleted: false })}
                  className="h-9 shrink-0 rounded-lg border border-line-strong bg-paper px-3 text-sm font-semibold hover:bg-soft"
                >
                  Keep {c.name}
                </button>
              </li>
            )
          return (
            <li key={c.letter} className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={e.name}
                  maxLength={20}
                  aria-label={`Name of ticket type ${c.letter}`}
                  onChange={(ev) => set(c.letter, { name: ev.target.value })}
                  className={`${input.replace('w-full', 'w-36')} font-bold`}
                />
                <span className="text-sm text-muted tabular-nums">
                  {c.letter}
                  {c.from} to {c.letter}
                  {c.to}
                </span>
                <div role="radiogroup" aria-label={`Add or remove ${e.name || c.letter} tickets`} className="flex h-10 shrink-0 rounded-lg border border-line-strong bg-paper p-1">
                  {(['add', 'remove'] as const).map((m) => (
                    <label
                      key={m}
                      className={`flex cursor-pointer items-center rounded-md px-3 text-sm font-semibold transition-colors duration-150 has-focus-visible:outline-2 has-focus-visible:outline-primary ${
                        e.mode === m ? (m === 'add' ? 'bg-accent text-accent-ink' : 'bg-bad text-on-flag') : 'text-muted hover:text-ink'
                      }`}
                    >
                      <input type="radio" name={`mode-${c.letter}`} value={m} checked={e.mode === m} onChange={() => set(c.letter, { mode: m })} className="sr-only" />
                      {m === 'add' ? 'Add' : 'Remove'}
                    </label>
                  ))}
                </div>
                <input
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="How many"
                  aria-label={`How many ${e.name || c.letter} tickets to ${e.mode}`}
                  value={e.howMany}
                  onChange={(ev) => set(c.letter, { howMany: ev.target.value })}
                  className={`${input.replace('w-full', 'w-28')} tabular-nums`}
                />
                {/* No confirm box: Edit details is a light-dismiss popover, so a click in a dialog over it would close it.
                    The marked row carries the warning instead, and nothing is deleted until Save. */}
                <button
                  type="button"
                  onClick={() => set(c.letter, { deleted: true, howMany: '' })}
                  aria-label={`Delete ticket type ${c.name}`}
                  className="h-10 rounded-lg px-3 text-sm font-semibold text-bad-text transition-colors duration-200 hover:bg-bad/10"
                >
                  Delete type
                </button>
              </div>
              {n > 0 && (
                <p aria-live="polite" className="text-xs text-muted">
                  {e.mode === 'add' ? 'Adds' : 'Removes'}{' '}
                  <strong className="text-ink tabular-nums">
                    {e.mode === 'add' ? `${c.letter}${pad(last + 1)} to ${c.letter}${pad(last + n)}` : `${c.letter}${pad(last - n + 1)} to ${c.letter}${c.to}`}
                  </strong>
                  .{e.mode === 'remove' && ' Only tickets with no name and no check-in can go.'}
                </p>
              )}
            </li>
          )
        })}
      </ul>
      {added ? (
        <div className="flex flex-col gap-1 border-t border-line pt-3">
          <p className="text-sm font-bold">New ticket type</p>
          <CategoryRow value={added} onChange={onAdded} onRemove={() => onAdded(null)} />
        </div>
      ) : (
        <button type="button" onClick={() => onAdded(emptyDraft())} className="w-fit text-sm font-semibold text-primary underline underline-offset-4">
          + Add ticket type
        </button>
      )}
      <p className="text-xs text-muted">A ticket type’s letter can’t change: it’s printed in its QR codes.</p>
      {problem && (
        <p role="alert" className="text-sm font-semibold text-bad-text">
          {problem}
        </p>
      )}
    </fieldset>
  )
}
