'use client'

import { useEffect, useId, useRef, type ReactNode } from 'react'
import type { SeatTable } from '@/lib/types'

/** A table's pop-up in the middle of the screen. Native modal <dialog>: traps focus; Esc, ✕ or a tap on the backdrop closes it. */
export default function TableDialog({ table, onClose, children }: { table: SeatTable | null; onClose(): void; children?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const title = useId()
  const isOpen = !!table
  useEffect(() => {
    const d = ref.current
    if (isOpen && !d?.open) d?.showModal()
    if (!isOpen && d?.open) d.close()
  }, [isOpen])

  return (
    <dialog
      ref={ref}
      aria-labelledby={title}
      onClose={(e) => e.target === e.currentTarget && onClose()}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(28rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/50"
    >
      {table && (
        <>
          <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-surface px-5 py-3">
            <h2 id={title} className="truncate text-xl font-extrabold">
              {table.shape === 'stage' ? 'Stage' : `Table ${table.name}`}
            </h2>
            <form method="dialog">
              <button aria-label="Close" className="grid size-10 shrink-0 place-items-center rounded-full text-2xl leading-none hover:bg-soft">
                ✕
              </button>
            </form>
          </div>
          <div className="flex flex-col gap-3 p-5">{children}</div>
        </>
      )}
    </dialog>
  )
}
