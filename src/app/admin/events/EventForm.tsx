'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useId, useRef, useState, useTransition } from 'react'
import { createEventAction, deleteEventAction, updateEventAction } from '../../actions'
import { MAX_TICKETS, isValidEventName, normalizeTicket } from '@/lib/qr'
import { cleanColumns, columnsProblem } from '@/lib/columns'
import type { Category, EventInfo, GuestColumn } from '@/lib/types'
import { typeChangesProblem, type TypeChange } from '@/lib/categories'
import { confirmDialog } from '../../confirm'
import { toast } from '../../toast'
import { CategoriesDialog, CategoryRow, type DraftCategory, draftCount, draftProblems, draftsToCategories, emptyDraft, startEdits, TicketTypesEditor, type TypeEdit, typeChangesFrom } from './Categories'
import GuestColumns from './GuestColumns'

const input =
  'h-10 w-full rounded-lg border border-line-strong bg-paper px-3 text-[0.9375rem] font-medium text-ink focus:border-primary focus:outline-none'
const label = 'flex flex-col gap-1 text-sm font-bold'
const secondary = 'flex h-10 items-center rounded-lg border border-line-strong px-3.5 text-[0.9375rem] font-semibold transition-colors duration-200 hover:bg-soft disabled:opacity-60'
const primary = 'flex h-10 items-center justify-center rounded-lg bg-accent px-4 text-[0.9375rem] font-bold text-accent-ink transition-colors duration-200 hover:bg-accent-hover disabled:opacity-60'

/** "New event": a button that opens the form, or the form straight away for a first event. */
export function NewEvent({ startOpen = false }: { startOpen?: boolean }) {
  const router = useRouter()
  const [open, setOpen] = useState(startOpen)
  const [name, setName] = useState('')
  const [range, setRange] = useState({ from: '', to: '' })
  // null = one plain range; otherwise the categories being typed (Adults · A, Kids · K…).
  const [cats, setCats] = useState<DraftCategory[] | null>(null)
  const [columns, setColumns] = useState<GuestColumn[]>([])
  const [error, setError] = useState('')
  const [created, setCreated] = useState('')
  const [pending, start] = useTransition()

  const nameProblem =
    !name.trim() ? ''
    : !isValidEventName(name.trim()) ? 'Use only letters, numbers, spaces and dashes (up to 40).'
    : ''
  // Numbers only: a letter in front is for ticket types (+ Add ticket type).
  const plain = (v: string) => (/^\s*\d+\s*$/.test(v) ? normalizeTicket(v) : null)
  const from = plain(range.from)
  const to = plain(range.to)
  const count = from && to ? Number(to) - Number(from) + 1 : 0
  const rangeEmpty = !range.from.trim() || !range.to.trim()
  const rangeProblem =
    rangeEmpty ? ''
    : !from || !to ? 'Use whole numbers, up to 9 digits.'
    : count < 1 ? 'The first ticket must come before the last.'
    : count > MAX_TICKETS ? `That’s ${count.toLocaleString('en')} tickets. An event can have up to ${MAX_TICKETS.toLocaleString('en')}.`
    : ''
  const catProblems = cats ? draftProblems(cats) : []
  const catTotal = cats ? cats.reduce((n, c) => n + draftCount(c), 0) : 0
  const catsIncomplete = !!cats && cats.some((c) => !c.name.trim() || !c.letter.trim() || !c.from.trim() || !c.to.trim())
  const catsProblem =
    !cats ? ''
    : catProblems.find(Boolean) ||
      (catTotal > MAX_TICKETS ? `That’s ${catTotal.toLocaleString('en')} tickets. An event can have up to ${MAX_TICKETS.toLocaleString('en')}.` : '')

  if (created && !open)
    return (
      <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl border border-ok/40 bg-ok/10 p-4">
        <p className="min-w-0 flex-1 font-semibold">
          Created <strong>{created}</strong>. Next, download its QR codes.
        </p>
        <Link href={`/admin/qr?event=${encodeURIComponent(created)}`} className={primary}>
          QR codes
        </Link>
        <button onClick={() => setCreated('')} className={secondary}>
          Done
        </button>
      </div>
    )

  if (!open)
    return (
      <button onClick={() => setOpen(true)} className={`${primary} w-fit gap-2`}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
        New event
      </button>
    )

  return (
    <form
      className="flex max-w-2xl flex-col gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-5"
      onSubmit={(ev) => {
        ev.preventDefault()
        if (!name.trim()) return setError('Type the event name first.')
        if (nameProblem) return setError(nameProblem)
        if (cats) {
          if (catsProblem) return setError(catsProblem)
          if (catsIncomplete) return setError('Fill in every ticket type: name, letter, first and last number.')
        } else {
          if (rangeProblem) return setError(rangeProblem)
          if (rangeEmpty) return setError('Type the first and last ticket number.')
        }
        const columnProblem = columnsProblem(columns)
        if (columnProblem) return setError(columnProblem)
        const f = new FormData(ev.currentTarget)
        start(async () => {
          setError('')
          const r = await createEventAction({
            name: name.trim(), date: String(f.get('date')), venue: String(f.get('venue')), details: String(f.get('details')),
            ticketFrom: cats ? '' : from!, ticketTo: cats ? '' : to!, status: 'open', categories: cats ? draftsToCategories(cats) : [], columns: cleanColumns(columns), tables: [],
          }).catch(() => ({ error: 'Couldn’t create the event. Check the connection and try again.' }))
          if (r.error) return setError(r.error)
          setCreated(name.trim())
          setName('')
          setRange({ from: '', to: '' })
          setCats(null)
          setColumns([])
          setOpen(false)
          router.refresh()
        })
      }}
    >
      <h2 className="text-lg font-extrabold">New event</h2>

      <div className="flex flex-col gap-1.5">
        <label className={label}>
          Event name
          <input
            name="name"
            maxLength={40}
            autoFocus={!startOpen}
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setError('')
            }}
            aria-invalid={!!nameProblem}
            aria-describedby="name-help"
            className={`${input} h-11 text-base`}
          />
        </label>
        <p id="name-help" className={`text-xs ${nameProblem ? 'font-semibold text-bad-text' : 'text-muted'}`}>
          {nameProblem || 'It’s printed inside every QR code, so it can’t be changed later.'}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>
          Date
          <input name="date" type="date" className={input} />
        </label>
        <label className={label}>
          Venue
          <input name="venue" autoComplete="off" className={input} />
        </label>
      </div>

      <label className={label}>
        <span>
          Details <span className="font-medium text-muted">(optional)</span>
        </span>
        <textarea name="details" rows={1} className={`${input} h-auto py-2`} />
      </label>

      {cats ? (
        <fieldset className="flex flex-col gap-2 rounded-xl bg-soft p-3">
          <legend className="float-left mb-1 text-sm font-bold">Ticket types</legend>
          <div className="clear-both flex flex-col gap-1">
            {cats.map((c, i) => (
              <CategoryRow
                key={i}
                value={c}
                problem={catProblems[i]}
                onChange={(d) => {
                  setCats(cats.map((x, j) => (j === i ? d : x)))
                  setError('')
                }}
                onRemove={cats.length > 1 ? () => setCats(cats.filter((_, j) => j !== i)) : undefined}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => setCats([...cats, emptyDraft()])} className="text-sm font-semibold text-primary underline underline-offset-4">
              + Add ticket type
            </button>
            <button type="button" onClick={() => setCats(null)} className="text-sm font-semibold text-muted underline underline-offset-4">
              Use one number range instead
            </button>
            <p aria-live="polite" className="ml-auto text-sm text-muted">
              {catTotal > 0 && (
                <>
                  <strong className="text-ink">{catTotal.toLocaleString('en')}</strong> tickets in all.
                </>
              )}
            </p>
          </div>
        </fieldset>
      ) : (
      <fieldset className="flex flex-col gap-1.5 rounded-xl bg-soft p-3">
        <legend className="float-left mb-1 text-sm font-bold">Ticket numbers</legend>
        <div className="clear-both flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            From
            <input
              inputMode="numeric"
              value={range.from}
              onChange={(e) => {
                setRange({ ...range, from: e.target.value })
                setError('')
              }}
              className={`${input.replace('w-full', 'w-28')} tabular-nums`}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            To
            <input
              inputMode="numeric"
              value={range.to}
              onChange={(e) => {
                setRange({ ...range, to: e.target.value })
                setError('')
              }}
              className={`${input.replace('w-full', 'w-28')} tabular-nums`}
            />
          </label>
          <p aria-live="polite" className={`pb-2.5 text-sm ${rangeProblem ? 'font-semibold text-bad-text' : 'text-muted'}`}>
            {rangeProblem || (rangeEmpty ? 'Type the first and last ticket number.' : (
              <>
                That’s <strong className="text-ink">{count.toLocaleString('en')}</strong> tickets.
              </>
            ))}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCats([emptyDraft(), emptyDraft()])}
          className="w-fit text-sm font-semibold text-primary underline underline-offset-4"
        >
          + Add ticket type
        </button>
        <p className="text-xs text-muted">Separate tickets for groups like adults and kids, numbered A0001, K0001.</p>
      </fieldset>
      )}

      <GuestColumns
        value={columns}
        onChange={(c) => {
          setColumns(c)
          setError('')
        }}
      />

      {error && (
        <p role="alert" className="font-semibold text-bad-text">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button disabled={pending} className={`${primary} min-w-40`}>
          {pending ? 'Creating tickets…' : 'Create event'}
        </button>
        {!startOpen && (
          <button type="button" disabled={pending} onClick={() => setOpen(false)} className={secondary}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

/**
 * Header controls on an event's page: "Edit" opens a dialog for date, venue and details;
 * the ⋯ menu holds Close / Reopen, with a second tap to confirm closing.
 */
export function EditEvent({ event, tickets = 0, checkedIn = 0 }: { event: EventInfo; tickets?: number; checkedIn?: number }) {
  const router = useRouter()
  const id = useId()
  const dialogId = `${id}-edit`
  const menuId = `${id}-menu`
  const deleteId = `${id}-delete`
  const categoriesId = `${id}-categories`
  const hasCategories = event.categories.length > 0
  const [typed, setTyped] = useState('')
  const [deleteError, setDeleteError] = useState('')

  const remove = () =>
    start(async () => {
      setDeleteError('')
      const r = await deleteEventAction(event.name, typed).catch(() => ({ error: 'Couldn’t delete. Try again.' }))
      if (r.error) return setDeleteError(r.error)
      toast(`Deleted ${event.name}.`)
      router.push('/admin/events')
      router.refresh()
    })
  const moreRef = useRef<HTMLButtonElement>(null)
  const [error, setError] = useState<{ where: 'details' | 'status'; text: string } | null>(null)
  const [dirty, setDirty] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [opened, setOpened] = useState(0) // remounts the form on each open, so it starts from the saved values
  const [columns, setColumns] = useState<GuestColumn[]>(event.columns)
  const [pending, start] = useTransition()
  const open = event.status === 'open'

  // Add or remove tickets at the end of the range.
  const [mode, setMode] = useState<'add' | 'remove'>('add')
  const [howMany, setHowMany] = useState('')
  const count = /^\d{1,5}$/.test(howMany.trim()) ? Number(howMany) : 0
  const pad = (n: number) => String(n).padStart(4, '0')
  const last = Number(event.ticketTo)
  // The tickets this change adds or removes, and the last ticket after it.
  const [changeFrom, changeTo, newLast] = mode === 'add' ? [pad(last + 1), pad(last + count), pad(last + count)] : [pad(last - count + 1), event.ticketTo, pad(last - count)]

  // Ticket types (events that have them): each type's name and Add/Remove, plus a new type.
  const [typeEdits, setTypeEdits] = useState<Record<string, TypeEdit>>(() => startEdits(event.categories))
  const [newType, setNewType] = useState<DraftCategory | null>(null)
  const typeChanges = typeChangesFrom(event.categories, typeEdits)
  const typeAdded = newType ? draftsToCategories([newType])[0] : undefined
  const typesProblem =
    !hasCategories ? ''
    : !typeChanges ? 'Type how many tickets as a whole number, like 50.'
    : newType && (!typeAdded!.name || !typeAdded!.letter || !typeAdded!.from || !typeAdded!.to) ? ''
    : (typeChangesProblem(event.categories, typeChanges, typeAdded) ?? '')
  const typesAdded = (typeChanges ?? []).some((c) => (c.change ?? 0) > 0) || !!typeAdded

  const save = (
    patch: Partial<Omit<EventInfo, 'name'>>,
    where: 'details' | 'status',
    change = 0,
    types?: { changes: TypeChange[]; added?: Category },
  ) =>
    start(async () => {
      setError(null)
      const r = await updateEventAction(event.name, patch, change, types).catch(() => ({ error: 'Couldn’t save. Try again.' }))
      if (r.error) return setError({ where, text: r.error })
      const n = Math.abs(change).toLocaleString('en')
      toast(
        patch.status === 'closed' ? 'Event closed. Scanning is off.'
        : patch.status === 'open' ? 'Event reopened.'
        : types && typesAdded ? 'Saved. Get the new tickets’ QR codes on the QR codes page.'
        : change > 0 ? `Added ${n} tickets (${changeFrom} to ${changeTo}). Get their QR codes on the QR codes page.`
        : change < 0 ? `Removed ${n} tickets (${changeFrom} to ${changeTo}). Tickets now run ${event.ticketFrom} to ${newLast}.`
        : 'Saved the event details.',
      )
      document.getElementById(where === 'details' ? dialogId : menuId)?.hidePopover()
      router.refresh()
    })

  // Popovers sit in the top layer; place the menu under its ⋯ button, right-aligned, kept on screen.
  const placeMenu = (menu: HTMLElement) => {
    const r = moreRef.current?.getBoundingClientRect()
    if (!r) return
    menu.style.top = `${r.bottom + 8}px`
    menu.style.left = `${Math.max(8, Math.min(r.right - menu.offsetWidth, window.innerWidth - menu.offsetWidth - 8))}px`
  }

  // Header-row sizes: a touch smaller on phones so the whole row fits on one line.
  const iconBtn =
    'flex size-9 shrink-0 items-center justify-center rounded-lg border border-line-strong text-ink transition-colors duration-200 hover:bg-soft sm:size-10'

  return (
    <>
      {/* From tablet width up; on phones "Edit details" is the first item in the ⋯ menu, so the row fits one line. */}
      <button
        type="button"
        popoverTarget={dialogId}
        className="hidden h-10 shrink-0 items-center gap-2 rounded-lg border border-line-strong px-3.5 text-[0.9375rem] font-semibold transition-colors duration-200 hover:bg-soft sm:flex"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
        Edit
      </button>
      <button ref={moreRef} type="button" popoverTarget={menuId} aria-label="More actions" className={iconBtn}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="19" cy="12" r="1.8" />
        </svg>
      </button>

      {/* ⋯ menu */}
      <div
        id={menuId}
        popover="auto"
        role="menu"
        aria-label="Event actions"
        onToggle={(e) => {
          if (e.newState === 'open') placeMenu(e.currentTarget)
          else setConfirming(false)
          setError(null)
        }}
        className="inset-auto m-0 w-64 rounded-xl border border-line-strong bg-surface p-1.5 text-ink shadow-[0_18px_40px_-16px_rgb(0_0_0/0.55)]"
      >
        <button type="button" role="menuitem" popoverTarget={dialogId} className="flex w-full items-center rounded-lg px-3 py-2.5 text-left text-[0.9375rem] font-semibold hover:bg-soft sm:hidden">
          Edit details
        </button>
        <div className="my-1 border-t border-line sm:hidden" />
        {!open ? (
          <button type="button" role="menuitem" disabled={pending} onClick={() => save({ status: 'open' }, 'status')} className="flex w-full items-center rounded-lg px-3 py-2.5 text-left hover:bg-soft">
            <span className="text-[0.9375rem] font-semibold">{pending ? 'Reopening…' : 'Reopen event'}</span>
          </button>
        ) : confirming ? (
          <div role="group" aria-label="Confirm closing" className="flex flex-col gap-2 rounded-lg bg-bad/10 p-3">
            <p className="text-sm font-semibold text-bad-text">Close {event.name}? Scanning stops on every phone.</p>
            <div className="flex gap-2">
              <button type="button" disabled={pending} onClick={() => save({ status: 'closed' }, 'status')} className="flex h-9 flex-1 items-center justify-center rounded-lg bg-bad text-sm font-bold text-on-flag disabled:opacity-60">
                {pending ? 'Closing…' : 'Yes, close it'}
              </button>
              <button type="button" disabled={pending} autoFocus onClick={() => setConfirming(false)} className="flex h-9 flex-1 items-center justify-center rounded-lg border border-line-strong text-sm font-semibold hover:bg-soft">
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button type="button" role="menuitem" onClick={() => setConfirming(true)} className="flex w-full items-center rounded-lg px-3 py-2.5 text-left hover:bg-soft">
            <span className="text-[0.9375rem] font-semibold text-bad-text">Close event…</span>
          </button>
        )}
        {error?.where === 'status' && <p role="alert" className="px-3 py-2 text-sm font-semibold text-bad-text">{error.text}</p>}
        <div className="my-1 border-t border-line" />
        <button type="button" role="menuitem" popoverTarget={deleteId} className="flex w-full items-center rounded-lg px-3 py-2.5 text-left hover:bg-soft">
          <span className="text-[0.9375rem] font-semibold text-bad-text">Delete event…</span>
        </button>
      </div>

      {/* Delete dialog: the Delete button only works once the exact event name is typed. */}
      <div
        id={deleteId}
        popover="auto"
        role="alertdialog"
        aria-labelledby={`${deleteId}-title`}
        aria-describedby={`${deleteId}-desc`}
        onToggle={(e) => {
          if (e.newState !== 'open') return
          setTyped('')
          setDeleteError('')
        }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100vw-2rem))] rounded-2xl border border-line bg-surface p-5 text-ink shadow-2xl backdrop:bg-black/60 overflow-y-auto"
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(ev) => {
            ev.preventDefault()
            if (typed === event.name) remove()
          }}
        >
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-bad/15 text-bad-text" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6" />
              </svg>
            </span>
            <div className="flex flex-col gap-1">
              <h2 id={`${deleteId}-title`} className="text-lg font-extrabold">
                Delete this event?
              </h2>
              <p id={`${deleteId}-desc`} className="text-sm text-muted">
                This permanently removes <strong className="text-ink">{event.name}</strong> with its{' '}
                {tickets.toLocaleString('en')} tickets, {checkedIn.toLocaleString('en')} check-ins and the scan log. It can’t be undone,
                and printed QR codes for it stop working.
              </p>
            </div>
          </div>
          <a
            href={`/api/export?event=${encodeURIComponent(event.name)}`}
            className="flex w-fit items-center gap-2 text-sm font-semibold text-ink underline underline-offset-4 hover:no-underline"
          >
            Download the ticket list first
          </a>
          <label className={label}>
            <span>
              Type <span className="rounded bg-soft px-1.5 py-0.5 font-mono text-[0.8125rem]">{event.name}</span> to confirm
            </span>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-invalid={typed !== '' && typed !== event.name}
              className={input}
            />
          </label>
          {deleteError && <p role="alert" className="text-sm font-semibold text-bad-text">{deleteError}</p>}
          <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
            <button type="button" popoverTarget={deleteId} popoverTargetAction="hide" className={secondary}>
              Cancel
            </button>
            <button
              disabled={pending || typed !== event.name}
              className="flex h-10 items-center rounded-lg bg-bad px-4 text-[0.9375rem] font-bold text-on-flag transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {pending ? 'Deleting…' : 'Delete event'}
            </button>
          </div>
        </form>
      </div>

      {open && !hasCategories && <CategoriesDialog id={categoriesId} event={event} />}

      {/* Edit dialog */}
      <div
        id={dialogId}
        popover="auto"
        role="dialog"
        aria-labelledby={`${dialogId}-title`}
        onToggle={(e) => {
          if (e.newState !== 'open') return
          setOpened((n) => n + 1)
          setDirty(false)
          setColumns(event.columns)
          setTypeEdits(startEdits(event.categories))
          setNewType(null)
          setMode('add')
          setHowMany('')
          setError(null)
        }}
        className={`m-auto max-h-[calc(100dvh-2rem)] ${hasCategories ? 'w-[min(40rem,calc(100vw-2rem))]' : 'w-[min(32rem,calc(100vw-2rem))]'} rounded-2xl border border-line bg-surface p-5 text-ink shadow-2xl backdrop:bg-black/50 overflow-y-auto`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h2 id={`${dialogId}-title`} className="text-lg font-extrabold">
              Edit event details
            </h2>
            <p className="text-sm text-muted">
              {hasCategories ? 'The name can’t change. Ticket types can be renamed or deleted, and tickets added or removed at the end of each.' : 'The name can’t change. Tickets can be added or removed at the end.'}
            </p>
          </div>
          <button
            type="button"
            popoverTarget={dialogId}
            popoverTargetAction="hide"
            aria-label="Close"
            className="-mt-1 -mr-1 flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-soft hover:text-ink"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <form
          key={opened}
          className="mt-4 grid gap-4 sm:grid-cols-2"
          onChange={() => setDirty(true)}
          onSubmit={(ev) => {
            ev.preventDefault()
            const f = new FormData(ev.currentTarget)
            if (howMany.trim() && !count) return setError({ where: 'details', text: `Type how many tickets to ${mode}, like 50.` })
            const columnProblem = columnsProblem(columns, event.columns)
            if (columnProblem) return setError({ where: 'details', text: columnProblem })
            if (newType && (!typeAdded!.name || !typeAdded!.letter || !typeAdded!.from || !typeAdded!.to))
              return setError({ where: 'details', text: 'Fill in the new ticket type: name, letter, first and last number.' })
            if (typesProblem) return setError({ where: 'details', text: typesProblem })
            const kept = cleanColumns(columns)
            const changed = JSON.stringify(kept) !== JSON.stringify(event.columns)
            // Removing a column deletes what was typed in it for every guest: ask first.
            const gone = event.columns.filter((c) => !kept.some((k) => k.id === c.id)).map((c) => c.name)
            const patch = { date: String(f.get('date')), venue: String(f.get('venue')), details: String(f.get('details')), ...(changed && { columns: kept }) }
            const types = hasCategories ? { changes: typeChanges ?? [], added: typeAdded } : undefined
            const go = () => save(patch, 'details', mode === 'add' ? count : -count, types)
            if (!gone.length) return go()
            const names = gone.join(', ')
            confirmDialog({
              title: `Remove ${names}?`,
              message: `What’s typed in ${gone.length > 1 ? 'these columns' : 'this column'} for every guest is deleted.`,
              action: gone.length > 1 ? 'Remove columns' : 'Remove column',
            }, document.getElementById(dialogId)).then((yes) => yes && go())
          }}
        >
          <label className={label}>
            Date
            <input name="date" type="date" defaultValue={event.date} className={input} />
          </label>
          <label className={label}>
            Venue
            <input name="venue" defaultValue={event.venue} placeholder="Where it’s held" className={input} />
          </label>
          <label className={`${label} sm:col-span-2`}>
            Details
            <textarea name="details" rows={3} defaultValue={event.details} placeholder="Anything volunteers should know" className={`${input} h-auto resize-y py-2`} />
          </label>
          {!hasCategories && (
          <fieldset className="flex flex-col gap-1.5 sm:col-span-2">
            <legend className="mb-1.5 text-sm font-semibold">
              Tickets <span className="font-medium text-muted">(optional)</span>
            </legend>
            <div className="flex gap-2">
              {/* Two-option switch (radios underneath): matches the theme, unlike a native dropdown's list. */}
              <div role="radiogroup" aria-label="Add or remove" className="flex h-10 shrink-0 rounded-lg border border-line-strong bg-paper p-1">
                {(['add', 'remove'] as const).map((m) => (
                  <label
                    key={m}
                    className={`flex cursor-pointer items-center rounded-md px-3.5 text-sm font-semibold transition-colors duration-150 has-focus-visible:outline-2 has-focus-visible:outline-primary ${
                      mode === m ? (m === 'add' ? 'bg-accent text-accent-ink' : 'bg-bad text-on-flag') : 'text-muted hover:text-ink'
                    }`}
                  >
                    <input
                      type="radio"
                      name="ticketMode"
                      value={m}
                      checked={mode === m}
                      onChange={() => {
                        setMode(m)
                        setError(null)
                      }}
                      className="sr-only"
                    />
                    {m === 'add' ? 'Add' : 'Remove'}
                  </label>
                ))}
              </div>
              <input
                aria-label={mode === 'add' ? 'How many tickets to add' : 'How many tickets to remove'}
                inputMode="numeric"
                autoComplete="off"
                placeholder="How many"
                value={howMany}
                onChange={(e) => {
                  setHowMany(e.target.value)
                  setError(null)
                }}
                className={`${input.replace('w-full', 'w-36')} tabular-nums`}
              />
            </div>
            <p aria-live="polite" className="text-xs text-muted">
              {!count ? (
                `Tickets now run ${event.ticketFrom} to ${event.ticketTo}.${mode === 'remove' ? ' Removing takes them off the end.' : ''}`
              ) : mode === 'remove' && last - count < Number(event.ticketFrom) ? (
                <span className="font-semibold text-bad-text">That’s every ticket. Keep at least one.</span>
              ) : (
                <>
                  {mode === 'add' ? 'Adds' : 'Removes'} <strong className="text-ink">{changeFrom === changeTo ? changeFrom : `${changeFrom} to ${changeTo}`}</strong>. Tickets will
                  run {event.ticketFrom} to {newLast}.
                  {mode === 'remove' && ' Only tickets with no name and no check-in can go.'}
                </>
              )}
            </p>
            {/* Its own step with its own warning: splitting renames every ticket, so printed QR codes stop working. */}
            {open && (
              <button type="button" popoverTarget={categoriesId} className="w-fit text-sm font-semibold text-primary underline underline-offset-4">
                Split into ticket types…
              </button>
            )}
          </fieldset>
          )}
          {hasCategories && (
            <div className="sm:col-span-2">
              <TicketTypesEditor
                cats={event.categories}
                edits={typeEdits}
                onEdits={(e) => {
                  setTypeEdits(e)
                  setDirty(true)
                  setError(null)
                }}
                added={newType}
                onAdded={(d) => {
                  setNewType(d)
                  setDirty(true)
                  setError(null)
                }}
                problem={typesProblem}
              />
            </div>
          )}
          <div className="sm:col-span-2">
            <GuestColumns
              value={columns}
              saved={event.columns}
              onChange={(c) => {
                setColumns(c)
                setDirty(true)
                setError(null)
              }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4 sm:col-span-2">
            {error?.where === 'details' && <p role="alert" className="mr-auto text-sm font-semibold text-bad-text">{error.text}</p>}
            <button type="button" popoverTarget={dialogId} popoverTargetAction="hide" className={secondary}>
              Cancel
            </button>
            <button disabled={pending || !dirty} className={primary}>
              {pending ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </>
  )
}
