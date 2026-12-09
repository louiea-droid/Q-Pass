'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { displayStep, onScreen, reelParts, screenName } from '@/lib/raffle'
import type { RaffleState, RaffleWinner } from '@/lib/types'
import { useRaffle } from './useRaffle'

const LOOPS = 6 // each reel is 0-9 repeated; a spin runs through five of them before it lands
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

  const parts = reelParts(view.winner?.ticket ?? '0000')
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

  return (
    <div className="flex flex-col items-center">
      <p className="font-semibold text-hero-muted" style={{ fontSize: u(2.6), marginBottom: u(3) }}>
        {!view.winner ? 'Next draw coming up' : showWinner ? 'Winner' : 'Drawing…'}
      </p>
      <div className="flex" style={{ gap: u(1.4) }} aria-hidden="true">
        {parts.letter && (
          <div className="flex items-center justify-center border border-hero-line font-extrabold text-hero-muted" style={{ width: u(12), height: u(17), fontSize: u(12.5), borderRadius: u(1.4) }}>
            {parts.letter}
          </div>
        )}
        {parts.digits.map((d, i) => (
          <Reel key={i} digit={view.winner ? d : null} spin={view.spin} animate={view.animate} seconds={stopAt(i)} />
        ))}
      </div>
      <div
        role="status"
        className={`max-w-[90%] text-center transition duration-500 motion-reduce:transition-none ${showWinner ? 'opacity-100' : 'opacity-0'}`}
        style={{ marginTop: u(4), transform: showWinner ? undefined : `translateY(${u(1.5)})` }}
      >
        {showWinner && view.winner && (
          <>
            <p className="font-extrabold tracking-tight wrap-anywhere" style={{ fontSize: u(5.4) }}>
              {screenName(view.winner)}
            </p>
            {view.winner.showName && view.winner.name.trim() && <span className="sr-only">Ticket {view.winner.ticket}</span>}
            <div className="mx-auto rounded-full bg-gold" style={{ width: u(10), height: u(0.5), marginTop: u(1.6) }} />
          </>
        )}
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
      s.style.transition = secs ? `transform ${secs}s cubic-bezier(.15,.75,.2,1)` : 'none'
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
    at.current = digit
    const t = setTimeout(() => (b.dataset.stopped = ''), seconds * 1000)
    return () => clearTimeout(t)
  }, [digit, spin, animate, seconds])

  return (
    <div
      ref={box}
      data-idle={digit === null ? '' : undefined}
      className="relative overflow-hidden border border-hero-line bg-black/20 transition-colors duration-300 before:absolute before:inset-x-0 before:top-0 before:z-10 before:h-[28%] before:bg-linear-to-b before:from-black/40 before:to-transparent after:absolute after:inset-x-0 after:bottom-0 after:z-10 after:h-[28%] after:bg-linear-to-t after:from-black/40 after:to-transparent data-idle:text-hero-line data-stopped:border-accent data-stopped:bg-accent data-stopped:text-accent-ink data-stopped:before:opacity-0 data-stopped:after:opacity-0 motion-reduce:transition-none"
      style={{ width: u(12), height: u(17), borderRadius: u(1.4) }}
    >
      <div ref={strip} className="flex flex-col will-change-transform">
        {Array.from({ length: LOOPS * 10 }, (_, k) => (
          <span key={k} className="flex shrink-0 items-center justify-center leading-none font-extrabold tabular-nums" style={{ height: u(17), fontSize: u(12.5) }}>
            {k % 10}
          </span>
        ))}
      </div>
    </div>
  )
}
