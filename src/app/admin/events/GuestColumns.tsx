'use client'

import { MAX_COLUMNS, columnsProblem, nextColumnId } from '@/lib/columns'
import type { GuestColumn } from '@/lib/types'

const input =
  'h-10 min-w-0 flex-1 rounded-lg border border-line-strong bg-paper px-3 text-[0.9375rem] font-medium text-ink focus:border-primary focus:outline-none'

/**
 * The extra columns of an event's guest table (Name and Note are always there).
 * `saved` = the columns already saved, so a new column never reuses the id of one being removed (it would inherit its values).
 */
export default function GuestColumns({
  value,
  onChange,
  saved = [],
}: {
  value: GuestColumn[]
  onChange: (columns: GuestColumn[]) => void
  saved?: GuestColumn[]
}) {
  const problem = columnsProblem(value, saved)
  return (
    <fieldset className="flex flex-col gap-2 rounded-xl bg-soft p-3">
      <legend className="float-left mb-1 text-sm font-bold">Guest columns</legend>
      <p className="clear-both text-xs text-muted">
        Every guest has a Name and a Note. Add a column if this event needs more, like Address, Phone or Table no.
      </p>
      {value.map((c, i) => (
        <div key={c.id} className="flex items-center gap-2">
          <input
            value={c.name}
            maxLength={30}
            autoComplete="off"
            placeholder="Column name"
            aria-label={`Column ${i + 1} name`}
            // A row just added is empty: start typing in it.
            autoFocus={!c.name && i === value.length - 1}
            onChange={(e) => onChange(value.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)))}
            className={input}
          />
          <button
            type="button"
            onClick={() => onChange(value.filter((x) => x.id !== c.id))}
            aria-label={`Remove column ${c.name || i + 1}`}
            className="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-ink"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      ))}
      {value.length < MAX_COLUMNS && (
        <button
          type="button"
          onClick={() => onChange([...value, { id: nextColumnId([...value, ...saved]), name: '' }])}
          className="w-fit text-sm font-semibold text-primary underline underline-offset-4"
        >
          + Add column
        </button>
      )}
      {problem && (
        <p role="alert" className="text-sm font-semibold text-bad-text">
          {problem}
        </p>
      )}
    </fieldset>
  )
}
