'use client'

import { pageList } from '@/lib/pagination'
import Select from '../Select'

const SIZES = [10, 25, 50, 100]

/** "Showing 1–25 of 1,001" · ‹ 1 2 3 … 41 › · Show [25]. `page` is 0-based. */
export default function Pager({
  page,
  size,
  total,
  onPage,
  onSize,
}: {
  page: number
  size: number
  total: number
  onPage: (page: number) => void
  onSize: (size: number) => void
}) {
  const pages = Math.max(1, Math.ceil(total / size))
  const from = total ? page * size + 1 : 0
  const to = Math.min(total, (page + 1) * size)
  const arrow =
    'flex size-9 items-center justify-center rounded-lg border border-line text-muted transition-colors duration-200 hover:bg-soft hover:text-ink disabled:pointer-events-none disabled:opacity-40'

  return (
    // Phones: "Showing…" and Show share the first row, the page buttons go under them. Wider: one row, pages in the middle.
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 border-t border-line pt-3 text-sm text-muted sm:grid-cols-[1fr_auto_1fr] sm:gap-3">
      <p>
        Showing{' '}
        <strong className="text-ink tabular-nums">
          {from.toLocaleString('en')}–{to.toLocaleString('en')}
        </strong>{' '}
        of <span className="tabular-nums">{total.toLocaleString('en')}</span>
      </p>

      <nav aria-label="Pages" className="order-last col-span-2 flex items-center justify-center gap-1 sm:order-0 sm:col-span-1">
        <button disabled={page === 0} onClick={() => onPage(page - 1)} aria-label="Previous page" className={arrow}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>
        {pageList(page + 1, pages).map((p, i) =>
          p === '…' ? (
            <span key={`gap-${i}`} className="w-6 text-center" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={p}
              onClick={() => onPage(p - 1)}
              aria-label={`Page ${p}`}
              aria-current={p === page + 1 ? 'page' : undefined}
              className={`h-9 min-w-9 rounded-lg px-2 font-semibold tabular-nums transition-colors duration-200 ${
                p === page + 1 ? 'bg-primary text-primary-ink' : 'text-ink hover:bg-soft'
              }`}
            >
              {p}
            </button>
          ),
        )}
        <button disabled={page >= pages - 1} onClick={() => onPage(page + 1)} aria-label="Next page" className={arrow}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
      </nav>

      <div className="flex items-center gap-2 justify-self-end">
        <span aria-hidden="true">Show</span>
        <Select label="Rows per page" compact value={size} onChange={(e) => onSize(Number(e.target.value))}>
          {SIZES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
      </div>
    </div>
  )
}
