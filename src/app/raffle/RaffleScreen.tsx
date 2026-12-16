'use client'

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { displayStep, numbered, onScreen, reelParts, screenName } from '@/lib/raffle'
import { SPOTS, bgStyle, colorVars, imageStyle, labelOf, type RaffleBg, type Spot } from '@/lib/raffleBg'
import type { RaffleState, RaffleWinner } from '@/lib/types'
import { useRaffle } from './useRaffle'
import { useSettings } from '../SettingsProvider'
import { spinScale } from '@/lib/settings'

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
    <main className="relative isolate flex min-h-dvh flex-1 flex-col items-center justify-center overflow-hidden bg-hero px-4 text-hero-ink [--u:min(1vw,1.78vh)]" style={colorVars(state?.colors)}>
      <Backdrop bg={state?.background} />
      <Stage state={state} event={event} />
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

/** The event's own background (Raffle → Background) behind the stage, dimmed so the white text and reels stay readable.
 *  Its holder must be `relative isolate`: the -z-10 keeps it above the holder's own color but under everything else. */
export function Backdrop({ bg }: { bg?: RaffleBg | null }) {
  const style = bgStyle(bg)
  if (!style) return null
  return (
    <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden" style={style}>
      {bg?.kind === 'image' && (
        // A plain <img>: the picker previews a local blob: image before upload, which next/image can't load.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={bg.url} alt="" draggable={false} className="size-full select-none" style={imageStyle(bg.framing)} />
      )}
      <div className={`absolute inset-0 ${bg?.kind === 'image' ? 'bg-black/50' : 'bg-black/30'}`} />
    </div>
  )
}

/** Labels placed in their spots around the stage's edge; two in one spot stack, in the order given. Sized by --u. */
export function LabelSpots({ labels }: { labels: { at: Spot; el: ReactNode }[] }) {
  return SPOTS.map(([spot]) => {
    const here = labels.filter((l) => l.at === spot)
    if (!here.length) return null
    const [v, h] = spot
    return (
      <div
        key={spot}
        className={`pointer-events-none absolute z-10 flex flex-col ${h === 'l' ? 'items-start' : h === 'r' ? 'items-end' : 'items-center'}`}
        style={{
          [v === 't' ? 'top' : 'bottom']: u(4),
          ...(h === 'l' ? { left: u(5) } : h === 'r' ? { right: u(4) } : { left: '50%', translate: '-50% 0' }),
          gap: u(0.8),
        }}
      >
        {here.map((l) => l.el)}
      </div>
    )
  })
}

type View = { id: number | null | undefined; winner?: RaffleWinner; spin: number; animate: boolean }

/**
 * What the room sees: headline, reels and the winner's name. Sized by --u from its container.
 * onSpinning: the winner id while its reels are still turning (null otherwise), so the Raffle page keeps it secret too.
 */
export function Stage({ state, event, onSpinning }: { state?: RaffleState; event: string; onSpinning?: (id: number | null) => void }) {
  // Settings: the words over the winner, the spin length (every reel's stop time scaled alike), and the church's logo.
  const { raffleHeadline, spin, logo } = useSettings()
  const scale = spinScale(spin)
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
    const t = setTimeout(() => setRevealed(view.spin), reduced() ? 0 : stopAt(parts.digits.length - 1) * scale * 1000 + 300)
    return () => clearTimeout(t)
  }, [view.spin, view.animate, parts.digits.length, scale])
  const showWinner = !!view.winner && (!view.animate || revealed === view.spin)

  // Layout effect: the page hears about the spin before it paints, so the winner never flashes in its list.
  const spinning = view.winner && !showWinner ? view.winner.id : null
  useLayoutEffect(() => onSpinning?.(spinning), [spinning, onSpinning])

  const shownDraw = draws.find((w) => w.id === view.winner?.id)
  const left = state?.left ?? 0

  // The event name and draw number, each on or off in its spot (Raffle → Background & colors); two in one spot stack.
  const name = labelOf(state?.colors, 'name')
  const draw = labelOf(state?.colors, 'draw')
  const labels = [
    name.show && {
      at: name.at,
      el: (
        <p key="name" className="flex items-center font-semibold text-hero-muted" style={{ fontSize: u(1.8), gap: u(1.2) }}>
          {/* The church's logo from Settings, when there is one; the Q-Pass mark stays off the room's screen. */}
          {logo && (
            // eslint-disable-next-line @next/next/no-img-element -- a Storage address chosen at run time
            <img src={logo.url} alt="" className="object-contain" style={{ width: u(4.5), height: u(4.5), borderRadius: u(1) }} />
          )}
          {event}
        </p>
      ),
    },
    draw.show && state && {
      at: draw.at,
      el: (
        <p key="draw" className="font-bold text-gold" style={{ fontSize: u(1.8) }}>
          {shownDraw ? `Draw ${shownDraw.n}` : `Draw ${draws.length + 1} next`}
        </p>
      ),
    },
  ].filter((l) => !!l)

  return (
    <div className="absolute inset-0 flex">
      <LabelSpots labels={labels} />
      <div className="relative flex min-w-0 flex-1 flex-col items-center justify-center">
        <div
          aria-hidden="true"
          className={`absolute inset-0 transition-opacity duration-700 motion-reduce:transition-none ${showWinner ? 'opacity-100' : 'opacity-0'}`}
          style={{ background: 'radial-gradient(ellipse 55% 42% at 50% 46%, color-mix(in srgb, var(--accent) 16%, transparent), transparent 70%)' }}
        />
        {/* Every part below has a fixed height in every state, so nothing on screen moves between waiting, drawing and winner. */}
        <div className="relative flex items-center justify-center" style={{ height: u(5), marginBottom: u(2.2) }}>
          {!view.winner ? (
            <p className="font-extrabold tracking-tight" style={{ fontSize: u(3.4) }}>
              Next draw coming up
            </p>
          ) : (
            <p className="font-bold text-hero-muted" style={{ fontSize: u(2.4) }}>
              {showWinner ? raffleHeadline : 'Drawing…'}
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
            <Reel key={i} digit={view.winner ? d : null} spin={view.spin} animate={view.animate} seconds={stopAt(i) * scale} />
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
