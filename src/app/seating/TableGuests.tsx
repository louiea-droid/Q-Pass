import type { SeatTable } from '@/lib/types'

/** What a table's pop-up shows: how full it is and who sits there. Nothing to change. */
export default function TableGuests({ table, guests }: { table: SeatTable; guests: { ticket: string; name: string }[] }) {
  if (table.shape === 'stage') return <p className="text-[15px] text-muted">The front of the room.</p>
  return (
    <>
      <p className={`text-sm font-semibold ${guests.length > table.seats ? 'text-bad-text' : 'text-muted'}`}>
        {guests.length}/{table.seats} seated
      </p>
      {guests.length ? (
        <ul className="flex flex-col divide-y divide-line">
          {guests.map((g, i) => (
            <li key={g.ticket || i} className="py-2 text-lg font-semibold">
              {g.name} {g.ticket && <span className="text-sm font-medium text-muted">{g.ticket}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[15px] text-muted">Nobody is seated here yet.</p>
      )}
    </>
  )
}
