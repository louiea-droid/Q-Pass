import Link from 'next/link'
import { pickedEvent, requireStaff } from '@/lib/guard'
import { pickableEvents } from '@/lib/display'
import { listEvents, listTickets } from '@/lib/store'
import EventPicker from '../EventPicker'
import ImportGuests from './ImportGuests'
import TicketsTable from './TicketsTable'

export default async function TicketsPage({ searchParams }: PageProps<'/admin/tickets'>) {
  await requireStaff('admin')
  const wanted = await pickedEvent(searchParams)
  // Asked for by name (the usual way here): its tickets load alongside the event list, not after it.
  const early = typeof wanted === 'string' && wanted ? listTickets(wanted).catch(() => null) : null
  const events = await listEvents()
  if (events.length === 0)
    return (
      <section className="flex max-w-xl flex-col gap-3 pt-2">
        <h1 className="text-2xl font-extrabold">No tickets yet</h1>
        <p className="text-[0.9375rem] text-muted">Create an event first. Its tickets will be listed here.</p>
        <Link href="/admin/events" className="flex h-10 w-fit items-center rounded-lg bg-accent px-4 text-[0.9375rem] font-bold text-accent-ink hover:bg-accent-hover">
          Create an event
        </Link>
      </section>
    )
  const event = events.find((e) => e.name === wanted) ?? events.find((e) => e.status === 'open') ?? events[0]
  const tickets = (event.name === wanted && (await early)) || (await listTickets(event.name))
  return (
    // Computers: exactly the window's height (less the admin main's lg:pt-5 and lg:pb-12), so the page itself never
    // scrolls; the table takes what's left and scrolls inside (TicketsTable).
    <div className="flex flex-col gap-4 lg:h-[calc(100dvh-4.25rem)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
          <h1 className="text-2xl font-extrabold">Tickets</h1>
          <p className="text-sm text-muted">
            {event.name}. Click any cell to edit it. Adding a name marks the ticket as given.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <EventPicker events={pickableEvents(events, event.name)} value={event.name} />
          <ImportGuests event={event.name} closed={event.status === 'closed'} tableClash={event.columns.some((c) => c.name.toLowerCase() === 'table')} />
          <a
            href={`/api/export?event=${encodeURIComponent(event.name)}`}
            className="flex h-10 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3.5 text-[0.9375rem] font-semibold transition-colors duration-200 hover:bg-soft"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
            </svg>
            Download list
          </a>
        </div>
      </div>
      <TicketsTable key={`${event.name}|${event.columns.map((c) => c.id).join()}|${event.tables.map((x) => x.id).join()}`} event={event.name} tickets={tickets} readOnly={event.status === 'closed'} categories={event.categories} columns={event.columns} tables={event.tables} />
    </div>
  )
}
