'use client'

import { useRef } from 'react'
import type { Room, SeatTable } from '@/lib/types'

/** The drag type for a guest's ticket number; any other dragged text (a selected name) isn't a ticket. */
export const GUEST_DRAG = 'application/x-qpass-ticket'

const clamp = (n: number, max: number) => Math.min(max, Math.max(0, n))
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

type Props = {
  tables: SeatTable[]
  counts: Map<string, number>
  selected?: string | null
  highlight?: string | null
  onOpen: (id: string) => void
  onSelect?: (id: string) => void
  /** Only then can tables be dragged or moved with the arrow keys. Positions are in rooms: 0 to room.w across, 0 to room.h down. */
  editable?: { onMove(id: string, x: number, y: number): void; onMoveEnd(id: string, x0: number, y0: number, x: number, y: number): void }
  /** Given: a guest name dragged from a list can be dropped on a table (the data is its ticket numbers, comma-separated: a family has several). */
  onDropGuest?: (ticket: string, tableId: string) => void
  /** A small picture (the Desk's guest card): small tables with only their names, so they don't overlap. */
  mini?: boolean
  /** An extended plan is bigger than the box and scrolls; tables keep their size. The mini map shows it all, shrunk. */
  room?: Room
  /** On computers the box takes its parent’s height (the Floor plan page); one room fits inside it whole, centred. */
  fill?: boolean
}

/** The room: tables and the stage where they stand. It fits the width it's given; tables shrink on a narrow map (a phone) so the whole room shows at once. */
export default function FloorMap({ tables, counts, selected, highlight, onOpen, onSelect, editable, onDropGuest, mini, room = { w: 1, h: 1 }, fill }: Props) {
  const { w, h } = room
  const plan = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: string; x0: number; y0: number; px: number; py: number; x: number; y: number; moved: boolean } | null>(null)
  // A drag ends in a click too; this stops that click opening the table.
  const dragged = useRef(false)
  const keyStart = useRef<{ id: string; x0: number; y0: number; x: number; y: number } | null>(null)
  // Pressing on empty floor and dragging moves the view (a mouse; fingers already scroll). Tables keep their own drag.
  const pan = useRef<{ px: number; py: number; left: number; top: number } | null>(null)
  const panBox = (w > 1 || h > 1) && !mini

  return (
    // The box is one room (16:10) and scrolls; the plan inside is the whole room. A one-room plan doesn't scroll: the
    // box's border leaves it under a pixel short, which would otherwise show a scrollbar for nothing. Table sizes follow the box (@container), not the plan.
    <div
      className={`w-full rounded-xl border border-line bg-soft ${mini ? '@container overflow-hidden' : fill ? 'thin-scroll flex aspect-16/10 overflow-auto [container-type:size] lg:aspect-auto lg:h-full' : `@container thin-scroll aspect-16/10 ${panBox ? 'overflow-auto' : 'overflow-hidden'}`} ${panBox ? 'cursor-grab active:cursor-grabbing' : ''}`}
      {...(panBox
        ? {
            onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
              if (e.pointerType !== 'mouse' || e.button !== 0 || (e.target as HTMLElement).closest('button')) return
              e.preventDefault() // no text selection while panning
              e.currentTarget.setPointerCapture(e.pointerId)
              pan.current = { px: e.clientX, py: e.clientY, left: e.currentTarget.scrollLeft, top: e.currentTarget.scrollTop }
            },
            onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
              const p = pan.current
              if (!p) return
              e.currentTarget.scrollLeft = p.left - (e.clientX - p.px)
              e.currentTarget.scrollTop = p.top - (e.clientY - p.py)
            },
            onPointerUp: () => (pan.current = null),
            onPointerCancel: () => (pan.current = null),
          }
        : {})}
    >
      <div ref={plan} className={`relative overflow-hidden ${fill ? 'm-auto shrink-0 rounded-lg ring-1 ring-line-strong' : ''}`} style={{ width: mini ? '100%' : fill ? `min(${w * 100}cqw, ${w * 160}cqh)` : `${w * 100}%`, aspectRatio: `${16 * w} / ${10 * h}` }}>
        {tables.map((t) => {
          const n = counts.get(t.id) ?? 0
          const on = t.id === selected
          const lit = t.id === highlight
          // Only a long table turns; its name and count turn back, so they stay upright.
          const spin = t.shape === 'long' ? (t.angle ?? 0) : 0
          const shape = mini
            ? `${t.shape === 'stage' ? 'h-5 w-16 rounded bg-ink text-paper' : `${t.shape === 'round' ? 'size-6 rounded-full' : 'h-5 w-9 rounded'} border ${on ? 'border-primary bg-accent text-accent-ink' : 'border-line-strong bg-surface'}`}`
            : t.shape === 'stage'
              ? 'h-7 w-24 rounded-md bg-ink text-paper @md:h-10 @md:w-32 @md:rounded-lg @2xl:h-12 @2xl:w-44'
              : `${t.shape === 'round' ? 'size-9 rounded-full @md:size-12 @2xl:size-16' : 'h-8 w-14 rounded-md @md:h-11 @md:w-20 @md:rounded-lg @2xl:h-12 @2xl:w-28'} border-2 ${
                  on || lit ? 'border-primary bg-accent text-accent-ink' : 'border-line-strong bg-surface'
                }`
          return (
            <button
              key={t.id}
              type="button"
              data-table-id={t.id}
              aria-pressed={editable ? on : undefined}
              aria-label={t.shape === 'stage' ? 'Stage' : `Table ${t.name}, ${n} of ${t.seats} seats`}
              style={{ left: `${(t.x / w) * 100}%`, top: `${(t.y / h) * 100}%`, rotate: `${spin}deg` }}
              className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center leading-tight select-none ${mini ? '[&_span]:text-[0.625rem]' : ''} ${
                editable ? 'cursor-grab touch-none active:cursor-grabbing' : 'cursor-pointer'
              } ${shape} ${
                lit
                  ? 'z-20 ring-4 ring-primary ring-offset-2 ring-offset-soft motion-safe:animate-pulse'
                  : on
                    ? 'z-10 ring-2 ring-ring ring-offset-2 ring-offset-soft'
                    : ''
              }`}
              {...(onDropGuest && t.shape !== 'stage'
                ? {
                    onDragOver: (e: React.DragEvent<HTMLButtonElement>) => e.preventDefault(),
                    onDrop: (e: React.DragEvent<HTMLButtonElement>) => {
                      e.preventDefault()
                      const ticket = e.dataTransfer.getData(GUEST_DRAG)
                      if (ticket) onDropGuest(ticket, t.id)
                    },
                  }
                : {})}
              // Selected on focus, not on pointer down: a name being edited saves (on blur) first.
              onFocus={() => onSelect?.(t.id)}
              // detail is 0 for Enter/Space, which always opens.
              onClick={(e) => {
                if (dragged.current && e.detail) dragged.current = false
                else onOpen(t.id)
              }}
              {...(editable ? {
                onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
                  if (e.button !== 0) return
                  e.currentTarget.setPointerCapture(e.pointerId)
                  dragged.current = false
                  drag.current = { id: t.id, x0: t.x, y0: t.y, px: e.clientX, py: e.clientY, x: t.x, y: t.y, moved: false }
                },
                onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
                  const d = drag.current
                  if (!d || d.id !== t.id || !plan.current) return
                  const dx = e.clientX - d.px
                  const dy = e.clientY - d.py
                  if (!d.moved && Math.hypot(dx, dy) < 4) return // a click, not a drag
                  d.moved = true
                  const box = plan.current.getBoundingClientRect()
                  d.x = clamp(d.x0 + (dx / box.width) * w, w)
                  d.y = clamp(d.y0 + (dy / box.height) * h, h)
                  editable.onMove(t.id, d.x, d.y)
                },
                onPointerUp: () => {
                  const d = drag.current
                  drag.current = null
                  dragged.current = !!d?.moved
                  if (d?.moved) editable.onMoveEnd(d.id, d.x0, d.y0, d.x, d.y)
                },
                onPointerCancel: () => {
                  const d = drag.current
                  if (d) editable.onMove(d.id, d.x0, d.y0)
                  drag.current = null
                },
                // Arrows move 1% per press (held: it repeats); it saves once the key is let go.
                onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
                  const a = ARROWS[e.key]
                  if (!a) return
                  e.preventDefault()
                  const k = (keyStart.current ??= { id: t.id, x0: t.x, y0: t.y, x: t.x, y: t.y })
                  k.x = clamp(t.x + a[0] / 100, w)
                  k.y = clamp(t.y + a[1] / 100, h)
                  editable.onMove(t.id, k.x, k.y)
                },
                onKeyUp: (e: React.KeyboardEvent<HTMLButtonElement>) => {
                  const k = keyStart.current
                  if (!ARROWS[e.key] || !k) return
                  keyStart.current = null
                  editable.onMoveEnd(k.id, k.x0, k.y0, k.x, k.y)
                },
              } : {})}
            >
              <span style={{ rotate: `${-spin}deg` }} className="flex max-w-full flex-col items-center">
                <span className="max-w-full truncate px-0.5 text-[0.6875rem] font-bold @md:px-1 @md:text-sm">{t.shape === 'stage' ? 'Stage' : t.name}</span>
                {t.shape !== 'stage' && !mini && <span className={`text-[0.625rem] @md:text-xs ${n > t.seats ? 'rounded bg-note px-1 font-extrabold text-note-ink' : 'opacity-75'}`}>{n}/{t.seats}</span>}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
