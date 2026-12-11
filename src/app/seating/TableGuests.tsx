import type { SeatTable } from '@/lib/types'

/** What a table's pop-up shows: how full it is and who sits there. Nothing to change. */
export default function TableGuests({ table, guests }: { table: SeatTable; guests: { ticket: string; name: string }[] }) {
  if (table.shape === 'stage') return <p className="text-[0.9375rem] text-muted">The front of the room.</p>
  // The scanner's copy has no ticket numbers: a group's tickets would be the same name over and over, so show it once.
  const rows = new Map<string, { ticket: string; name: string; count: number }>()
  for (const g of guests) {
    const key = g.ticket || g.name.trim().toLowerCase()
    const row = rows.get(key)
    if (row) row.count++
    else rows.set(key, { ...g, count: 1 })
  }
  return (
    <>
      <p className={`text-sm font-semibold ${guests.length > table.seats ? 'text-bad-text' : 'text-muted'}`}>
        {guests.length}/{table.seats} seated
      </p>
      {guests.length ? (
        <ul className="flex flex-col divide-y divide-line">
          {[...rows.values()].map((g, i) => (
            <li key={g.ticket || i} className="py-2 text-lg font-semibold">
              {g.name} {g.ticket && <span className="text-sm font-medium text-muted">{g.ticket}</span>}
              {g.count > 1 && <span className="text-sm font-medium text-muted">· {g.count} seats</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[0.9375rem] text-muted">Nobody is seated here yet.</p>
      )}
    </>
  )
}
