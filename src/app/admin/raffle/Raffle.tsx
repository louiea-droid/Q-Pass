'use client'

import { useState } from 'react'
import { drawWinnerAction, takeBackWinnerAction, type ActionResult } from '@/app/actions'
import { confirmDialog } from '@/app/confirm'
import { toast } from '@/app/toast'
import { Backdrop, Stage } from '@/app/raffle/RaffleScreen'
import { colorVars } from '@/lib/raffleBg'
import BackgroundPicker from './BackgroundPicker'
import { useSettings } from '@/app/SettingsProvider'
import { useRaffle } from '@/app/raffle/useRaffle'
import { onScreen } from '@/lib/raffle'
import type { RaffleState, RaffleWinner } from '@/lib/types'

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
const who = (w: RaffleWinner) => (w.name.trim() ? `${w.ticket} ${w.name.trim()}` : `Ticket ${w.ticket}`)
const ghost = 'flex h-10 cursor-pointer items-center justify-center whitespace-nowrap rounded-xl border border-line-strong px-3 text-sm font-semibold transition-colors duration-200 hover:bg-soft disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent'

const icon = (d: React.ReactNode) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
)

/** picker: the event switcher, shown in the page header beside the display screen's links. */
export default function Raffle({ event, initial, picker }: { event: string; initial?: RaffleState; picker: React.ReactNode }) {
  const { state, error: loadError, refresh } = useRaffle(event, 2000, initial)
  const [showName, setShowName] = useState(useSettings().showNameDefault)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  // The winner whose reels are still turning in the preview: kept out of the list until they stop.
  const [spinning, setSpinning] = useState<number | null>(null)
  const winners = (state?.winners ?? []).filter((w) => w.id !== spinning)
  const left = state?.left ?? 0
  const current = state && onScreen(state.winners)
  const busy = pending || spinning !== null
  const displayPath = `/raffle?event=${encodeURIComponent(event)}`

  async function run(act: () => Promise<ActionResult>, done = '') {
    setPending(true)
    setError('')
    const r = await act()
    await refresh()
    setPending(false)
    if (r.error) setError(r.error)
    else if (done) toast(done)
  }

  async function undo(w: RaffleWinner) {
    const ok = await confirmDialog({ title: 'Undo this draw?', message: `${who(w)} goes back in the draw, and the screen goes back to waiting.`, action: 'Undo draw' })
    if (ok) run(() => takeBackWinnerAction(event, w.id, 'undo'), 'Draw undone')
  }
  async function redraw(w: RaffleWinner) {
    const ok = await confirmDialog({ title: `Redraw ticket ${w.ticket}?`, message: `${who(w)} goes back in the draw, and a new winner is drawn now.`, action: 'Redraw' })
    if (ok) run(() => drawWinnerAction(event, showName, w.id))
  }
  async function remove(w: RaffleWinner) {
    const ok = await confirmDialog({ title: `Remove ticket ${w.ticket}?`, message: `${who(w)} is taken out of the raffle and can’t win again. Press Draw for a new winner.`, action: 'Remove' })
    if (ok) run(() => takeBackWinnerAction(event, w.id, 'remove'), 'Removed from the raffle')
  }
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(location.origin + displayPath)
      toast('Display screen link copied')
    } catch {
      setError('Couldn’t copy. Open the display screen and copy the address from the browser instead.')
    }
  }

  const live = winners.filter((w) => !w.removed).length

  return (
    // Computers: exactly the window's height (less the admin main's lg:pt-5 and lg:pb-12), so the page never scrolls;
    // the summary under the controls takes whatever is left, and the winners list scrolls inside its own panel.
    <div className="flex flex-col gap-4 lg:h-[calc(100dvh-4.25rem)]">
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="flex min-w-0 flex-1 basis-60 flex-col">
          <h1 className="text-2xl font-extrabold">Raffle</h1>
          <p className="text-sm text-muted">Winners are drawn from the guests who checked in.</p>
        </div>
        {/* Phones: the two display buttons share a row, the event picker under them. */}
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <a href={displayPath} target="_blank" rel="noopener" className={`${ghost} gap-2 bg-surface`}>
            {icon(<><rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 17v4" /></>)}
            Open display screen
          </a>
          <button type="button" onClick={copyLink} className={`${ghost} gap-2 bg-surface`}>
            {icon(<><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" /><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" /></>)}
            Copy link
          </button>
          <BackgroundPicker event={event} current={state?.background} currentColors={state?.colors} onSaved={refresh} className={`${ghost} col-span-2 gap-2 bg-surface sm:col-auto`} />
          <div className="col-span-2 empty:hidden sm:contents">{picker}</div>
        </div>
      </div>

      <div className="grid gap-2 sm:gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)]">
        <section aria-label="Draw" className="flex flex-col gap-2 sm:gap-3 lg:min-h-0">
          {/* The display screen, live: the same stage, spinning as the room sees it. Phones: projector-shaped.
              Computers: it takes all the height the controls and summary leave, and the stage scales to fit both ways. */}
          <div className="@container relative isolate flex aspect-video shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-hero text-hero-ink [--u:1cqw] lg:aspect-auto lg:min-h-48 lg:flex-1 lg:shrink lg:[container-type:size] lg:[--u:min(1cqw,1.78cqh)]" style={colorVars(state?.colors)}>
            <span className="absolute top-2 left-3 flex items-center gap-1.5 text-[0.6875rem] font-bold text-hero-muted sm:top-3 sm:left-4 sm:gap-2 sm:text-xs">
              <span className="size-2 rounded-full bg-accent" aria-hidden="true" />
              Live on the display screen
            </span>
            <Backdrop bg={state?.background} />
            <Stage state={state} event={event} onSpinning={setSpinning} />
          </div>

          {/* One row: what the screen will show on the left, the actions on the right (Draw last, the main one). */}
          <div className="flex shrink-0 flex-col gap-2 rounded-2xl border border-line bg-surface p-2 sm:p-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={showName}
                onClick={() => setShowName(!showName)}
                className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl px-2 text-left transition-colors duration-200 hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors duration-200 motion-reduce:transition-none ${showName ? 'bg-accent' : 'bg-line-strong'}`}>
                  <span className={`absolute top-[3px] left-[3px] size-[18px] rounded-full bg-white shadow transition-transform duration-200 motion-reduce:transition-none ${showName ? 'translate-x-4' : ''}`} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm leading-tight font-semibold">Show winner’s name</span>
                  <span className="block text-xs leading-tight text-muted">{showName ? 'Name and ticket number on the screen' : 'Only the ticket number on the screen'}</span>
                </span>
              </button>
              <button type="button" className={`${ghost} h-11 shrink-0 gap-1.5 sm:h-12 sm:px-4`} disabled={busy || !current} onClick={() => current && undo(current)}>
                {icon(<><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></>)}
                <span>Undo<span className="hidden sm:inline"> last draw</span></span>
              </button>
              {/* Phones: Draw floats above the menu bar, under the thumb. Wider screens: here, last in the row. */}
              <button
                type="button"
                onClick={() => run(() => drawWinnerAction(event, showName))}
                disabled={busy || left === 0}
                className="fixed inset-x-3 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.75rem)] z-30 mx-auto flex h-13 max-w-lg cursor-pointer items-center justify-center gap-2 rounded-2xl bg-accent px-6 text-lg font-extrabold text-accent-ink shadow-[0_10px_30px_-8px_rgb(0_0_0/0.35)] transition-[filter] hover:brightness-95 disabled:cursor-default disabled:opacity-60 disabled:hover:brightness-100 sm:static sm:inset-auto sm:mx-0 sm:h-12 sm:min-w-60 sm:max-w-none sm:text-base sm:shadow-none"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="3" width="18" height="18" rx="3" />
                  <circle cx="8.5" cy="8.5" r="1" fill="currentColor" />
                  <circle cx="15.5" cy="15.5" r="1" fill="currentColor" />
                  <circle cx="12" cy="12" r="1" fill="currentColor" />
                </svg>
                {spinning !== null ? 'Drawing…' : pending ? 'One moment…' : left === 0 ? (winners.length ? 'Everyone in the draw has won' : 'Nobody has checked in yet') : winners.length ? 'Draw next winner' : 'Draw a winner'}
              </button>
            </div>
            {(error || loadError) && (
              <p role="alert" className={`px-2 text-sm font-semibold ${error ? 'text-bad-text' : 'text-muted'}`}>
                {error || (loadError === 'signedOut' ? 'You’re signed out. Reload the page to sign in again.' : loadError)}
              </p>
            )}
          </div>
          <Summary state={state} winners={winners} />
        </section>

        {/* Computers: as tall as the draw beside it, scrolling inside. Phones: below, full length. */}
        <section aria-labelledby="winners" className="flex min-h-32 flex-col overflow-hidden rounded-2xl border border-line bg-surface lg:relative">
          <div className="flex flex-col lg:absolute lg:inset-0">
            <div className="flex items-baseline justify-between gap-2 border-b border-line px-3 py-2 sm:px-4 sm:py-3">
              <h2 id="winners" className="text-base font-extrabold">
                Winners
              </h2>
              {live > 0 && <span className="text-xs font-semibold text-muted">{live === 1 ? '1 winner' : `${live} winners`}</span>}
            </div>
            {winners.length === 0 ? (
              <p className="m-auto max-w-56 p-4 text-center text-sm text-muted sm:p-6">No winners yet. Each winner leaves the draw, so nobody wins twice.</p>
            ) : (
              <ol className="flex flex-1 flex-col divide-y divide-line overflow-y-auto">
                {winners.map((w) => (
                  // The whole name shows (it wraps, never cut off); when there's no room beside it, the buttons go to their own line.
                  <li key={w.id} className={`flex flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-1.5 sm:px-3 sm:py-2 ${w.removed ? 'text-muted' : ''}`}>
                    <span className="flex min-w-0 flex-1 basis-32 items-center gap-2">
                      <span className="shrink-0 rounded-md bg-soft px-1.5 py-0.5 text-sm font-extrabold tabular-nums">{w.ticket}</span>
                      <span className="min-w-0">
                        {/* The number is already beside it, so an unnamed ticket says so instead of repeating it. */}
                        <span className={`block text-[0.9375rem] leading-snug wrap-anywhere ${w.name.trim() ? 'font-semibold' : 'text-muted italic'} ${w.removed ? 'line-through' : ''}`}>
                          {w.name.trim() || 'No name'}
                        </span>
                        <span className="block text-xs leading-tight text-muted">
                          {time(w.drawnAt)}
                          {w.removed && ', removed from the raffle'}
                        </span>
                      </span>
                    </span>
                    {w.removed ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => run(() => takeBackWinnerAction(event, w.id, 'restore'), `Ticket ${w.ticket} is back in the draw`)}
                        aria-label={`Put ticket ${w.ticket} back in the draw`}
                        className={`${ghost} ml-auto h-9 shrink-0 px-2.5 text-xs text-ink`}
                      >
                        Put back
                      </button>
                    ) : (
                      <span className="ml-auto flex shrink-0 gap-1.5">
                        <button type="button" disabled={busy} onClick={() => redraw(w)} aria-label={`Redraw ticket ${w.ticket}`} className={`${ghost} h-9 px-2.5 text-xs`}>
                          Redraw
                        </button>
                        <button type="button" disabled={busy} onClick={() => remove(w)} aria-label={`Remove ticket ${w.ticket}`} className={`${ghost} h-9 px-2.5 text-xs text-bad-text`}>
                          Remove
                        </button>
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>
      </div>
      {/* Room for the floating Draw button at the end of the page on phones. */}
      <div className="h-14 sm:hidden" aria-hidden="true" />
    </div>
  )
}

/**
 * The raffle in numbers, under the controls. On computers it takes the rest of the window's height (tiles stretch).
 * `winners` leaves out the one still spinning, so nothing here gives the result away early.
 */
function Summary({ state, winners }: { state?: RaffleState; winners: RaffleWinner[] }) {
  const left = state?.left ?? 0
  const live = winners.filter((w) => !w.removed)
  const last = live[0]
  const tiles = [
    { label: 'Checked in', value: state?.checkedIn?.toLocaleString('en') ?? '–', note: 'guests here' },
    { label: 'In the draw', value: left.toLocaleString('en'), note: 'can still win' },
    { label: 'Winners', value: live.length.toLocaleString('en'), note: 'drawn so far' },
    { label: 'Removed', value: (winners.length - live.length).toLocaleString('en'), note: 'can’t win again' },
    { label: 'Last draw', value: last ? time(last.drawnAt) : '–', note: last ? (last.drawnBy ? `by ${last.drawnBy}` : `ticket ${last.ticket}`) : 'no draws yet' },
  ]
  return (
    <dl aria-label="Raffle summary" className="grid shrink-0 grid-cols-3 gap-2 rounded-2xl border border-line bg-surface p-2 sm:p-2.5 xl:grid-cols-5">
      {tiles.map((t) => (
        <div key={t.label} className="flex min-w-0 flex-col justify-center rounded-xl bg-soft/60 px-2.5 py-2 sm:px-3">
          <dt className="text-xs leading-tight font-semibold text-muted">{t.label}</dt>
          <dd className="truncate text-lg font-extrabold tabular-nums sm:text-xl">{t.value}</dd>
          <dd className="line-clamp-2 text-xs leading-tight wrap-anywhere text-muted">{t.note}</dd>
        </div>
      ))}
    </dl>
  )
}
