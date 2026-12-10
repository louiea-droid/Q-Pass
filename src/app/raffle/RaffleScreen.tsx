'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { displayStep, numbered, onScreen, reelParts, screenName } from '@/lib/raffle'
import type { RaffleState, RaffleWinner } from '@/lib/types'
import { useRaffle } from './useRaffle'

const LOOPS = 4 // each reel is 0-9 repeated; a spin runs through three of them before it lands (more is too fast to look smooth)
const stopAt = (i: number) => 2.2 + i * 0.9 // seconds until reel i stops, left to right
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// --u: one unit of the stage, set by whoever holds it (the projector page, or the small preview on Raffle).
const u = (n: number) => `calc(var(--u)*${n})`

/** The projector page: the stage, full screen. */
export default function RaffleScreen({ event }: { event: string }) {
  const { state, error } = useRaffle(event, 1000)
  const [full, setFull] = useState(false)

  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])

  return (
    <main className="relative flex min-h-dvh flex-1 flex-col items-center justify-center overflow-hidden bg-hero px-4 text-hero-ink [--u:min(1vw,1.78vh)]">
      <p className="absolute font-semibold text-hero-muted" style={{ top: u(4), left: u(5), fontSize: u(1.8) }}>
        {event}
      </p>
      <Stage state={state} />
      {error && (
        <p role="alert" className="absolute bottom-4 left-1/2 -translate-x-1/2 text-center text-sm text-hero-muted">
          {error === 'signedOut' ? (
            <>
              Signed out. <a href="/signin" className="font-bold underline">Sign in again on this laptop.</a>
            </>
          ) : (
            error
          )}
        </p>
      )}
      {!full && (
        <button
          type="button"
          onClick={() => document.documentElement.requestFullscreen?.()}
          className="absolute right-4 bottom-4 h-10 rounded-lg border border-hero-line px-3 text-sm font-semibold text-hero-muted hover:text-hero-ink focus-visible:outline-2 focus-visible:outline-hero-ink"
        >
          Full screen
        </button>
      )}
    </main>
  )
}

type View = { id: number | null | undefined; winner?: RaffleWinner; spin: number; animate: boolean }

/**
 * What the room sees: headline, reels and the winner's name. Sized by --u from its container.
 * onSpinning: the winner id while its reels are still turning (null otherwise), so the Raffle page keeps it secret too.
 */
export function Stage({ state, onSpinning }: { state?: RaffleState; onSpinning?: (id: number | null) => void }) {
  const [view, setView] = useState<View>({ id: undefined, spin: 0, animate: false })
  const [revealed, setRevealed] = useState(-1)

  // New data decides what the stage does (spin, show, back to waiting) as it renders, not in an effect.
  const latest = state && onScreen(state.winners)
  if (state) {
    const step = displayStep(view.id, latest)
    if (step !== 'stay')
      setView({ id: latest?.id ?? null, winner: step === 'idle' ? undefined : latest, spin: view.spin + 1, animate: step === 'spin' })
  }

  const draws = state ? numbered(state.winners) : []
  // Waiting: the reels take the shape of the last ticket drawn (letter tile, digit count), so the next draw doesn't reshape the row.
  const parts = reelParts(view.winner?.ticket ?? state?.winners[0]?.ticket.replace(/\d/g, '0') ?? '0000')
  // The name comes in once the last reel has stopped.
  useEffect(() => {
    if (!view.animate) return
    const t = setTimeout(() => setRevealed(view.spin), reduced() ? 0 : stopAt(parts.digits.length - 1) * 1000 + 300)
    return () => clearTimeout(t)
  }, [view.spin, view.animate, parts.digits.length])
  const showWinner = !!view.winner && (!view.animate || revealed === view.spin)

  // Layout effect: the page hears about the spin before it paints, so the winner never flashes in its list.
  const spinning = view.winner && !showWinner ? view.winner.id : null
  useLayoutEffect(() => onSpinning?.(spinning), [spinning, onSpinning])

  const shownDraw = draws.find((w) => w.id === view.winner?.id)
  const left = state?.left ?? 0

  return (
    <div className="absolute inset-0 flex">
      <div className="relative flex min-w-0 flex-1 flex-col items-center justify-center">
        <div
          aria-hidden="true"
          className={`absolute inset-0 transition-opacity duration-700 motion-reduce:transition-none ${showWinner ? 'opacity-100' : 'opacity-0'}`}
          style={{ background: 'radial-gradient(ellipse 55% 42% at 50% 46%, color-mix(in srgb, var(--accent) 16%, transparent), transparent 70%)' }}
        />
        {state && (
          <p className="absolute font-bold text-gold" style={{ top: u(4), right: u(4), fontSize: u(1.8) }}>
            {shownDraw ? `Draw ${shownDraw.n}` : `Draw ${draws.length + 1} next`}
          </p>
        )}
        {/* Every part below has a fixed height in every state, so nothing on screen moves between waiting, drawing and winner. */}
        <div className="relative flex items-center justify-center" style={{ height: u(5), marginBottom: u(2.2) }}>
          {!view.winner ? (
            <p className="font-extrabold tracking-tight" style={{ fontSize: u(3.4) }}>
              Next draw coming up
            </p>
          ) : (
            <p className="font-bold text-hero-muted" style={{ fontSize: u(2.4) }}>
              {showWinner ? 'Winner' : 'Drawing…'}
            </p>
          )}
        </div>
        <div className="relative flex" style={{ gap: u(1.1) }} aria-hidden="true">
          {parts.letter && (
            <div className={`flex items-center justify-center border border-hero-line font-extrabold text-hero-muted ${view.winner ? '' : 'border-dashed'}`} style={{ width: u(9.5), height: u(13.5), fontSize: u(10), borderRadius: u(1.1) }}>
              {view.winner && parts.letter}
            </div>
          )}
          {parts.digits.map((d, i) => (
            <Reel key={i} digit={view.winner ? d : null} spin={view.spin} animate={view.animate} seconds={stopAt(i)} />
          ))}
        </div>
        <div className="relative flex w-full flex-col items-center" style={{ height: u(14), marginTop: u(3) }}>
          {!view.winner && state && (
            <div className="text-center">
              <p className="leading-none font-extrabold tracking-tight text-accent tabular-nums" style={{ fontSize: u(8.5) }}>
                {left.toLocaleString('en')}
              </p>
              <p className="font-semibold text-hero-muted" style={{ fontSize: u(2), marginTop: u(0.8) }}>
                {left === 1 ? 'ticket' : 'tickets'} still in the draw
              </p>
            </div>
          )}
          {view.winner && !showWinner && <div aria-hidden="true" className="bg-hero-line opacity-60" style={{ width: u(30), height: u(4.4), borderRadius: u(1) }} />}
          <div
            role="status"
            className={`max-w-[90%] text-center transition duration-500 motion-reduce:transition-none ${showWinner ? 'opacity-100' : 'opacity-0'}`}
            style={{ transform: showWinner ? undefined : `translateY(${u(1.5)})` }}
          >
            {showWinner && view.winner && (
              <>
                <p className="line-clamp-2 leading-tight font-extrabold tracking-tight wrap-anywhere" style={{ fontSize: u(4.7) }}>
                  {screenName(view.winner)}
                </p>
                {view.winner.showName && view.winner.name.trim() && <span className="sr-only">Ticket {view.winner.ticket}</span>}
                <div className="mx-auto rounded-full bg-gold" style={{ width: u(8.6), height: u(0.45), marginTop: u(1.4) }} />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** One digit reel. Spins through LOOPS of 0-9 and lands on `digit`; null shows it dimmed, waiting. */
function Reel({ digit, spin, animate, seconds }: { digit: number | null; spin: number; animate: boolean; seconds: number }) {
  const box = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const at = useRef(0) // the digit it shows now, so the next spin starts from there

  useLayoutEffect(() => {
    const s = strip.current!
    const b = box.current!
    // % of the strip's own height, so it stays right when the window is resized.
    const to = (k: number, secs = 0) => {
      // Spins up from rest, then a long slow settle: a hard start moves the digits too far per frame to read as a spin.
      s.style.transition = secs ? `transform ${secs}s cubic-bezier(.4,0,.1,1)` : 'none'
      s.style.transform = `translateY(${(-k * 100) / (LOOPS * 10)}%)`
    }
    delete b.dataset.stopped
    if (digit === null) {
      at.current = 0
      return to(0)
    }
    const end = (LOOPS - 1) * 10 + digit
    if (!animate || reduced()) {
      at.current = digit
      b.dataset.stopped = ''
      return to(end)
    }
    to(at.current)
    void s.offsetHeight // apply the start position before the transition begins
    to(end, seconds)
    // Motion blur while it's fast, so the digits smear like a real reel instead of strobing.
    const blur = s.animate([{ filter: 'blur(0)' }, { filter: 'blur(3px)', offset: 0.25 }, { filter: 'blur(2px)', offset: 0.55 }, { filter: 'blur(0)', offset: 0.85 }], seconds * 1000)
    at.current = digit
    const t = setTimeout(() => (b.dataset.stopped = ''), seconds * 1000)
    return () => {
      clearTimeout(t)
      blur.cancel()
    }
  }, [digit, spin, animate, seconds])

  return (
    <div
      ref={box}
      data-idle={digit === null ? '' : undefined}
      className="relative overflow-hidden border border-hero-line bg-black/20 transition-colors duration-300 before:absolute before:inset-x-0 before:top-0 before:z-10 before:h-[28%] before:bg-linear-to-b before:from-black/40 before:to-transparent after:absolute after:inset-x-0 after:bottom-0 after:z-10 after:h-[28%] after:bg-linear-to-t after:from-black/40 after:to-transparent data-idle:border-dashed data-idle:text-hero-line data-stopped:border-accent data-stopped:bg-accent data-stopped:text-accent-ink data-stopped:before:opacity-0 data-stopped:after:opacity-0 motion-reduce:transition-none"
      style={{ width: u(9.5), height: u(13.5), borderRadius: u(1.1) }}
    >
      <div ref={strip} className="flex flex-col will-change-transform">
        {Array.from({ length: LOOPS * 10 }, (_, k) => (
          <span key={k} className="flex shrink-0 items-center justify-center leading-none font-extrabold tabular-nums" style={{ height: u(13.5), fontSize: u(10) }}>
            {k % 10}
          </span>
        ))}
      </div>
    </div>
  )
}
