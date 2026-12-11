import Link from 'next/link'
import { pickedEvent, requireStaff } from '@/lib/guard'
import { pickableEvents } from '@/lib/display'
import { listEvents, listTickets } from '@/lib/store'
import Desk from './Desk'
import EventPicker from './EventPicker'
import ScannerShare from './ScannerShare'

export default async function CheckInDesk({ searchParams }: PageProps<'/admin'>) {
  const staff = await requireStaff('admin')
  const wanted = await pickedEvent(searchParams)
  // Asked for by name (the usual way here): its tickets load alongside the event list, not after it.
  const early = typeof wanted === 'string' && wanted ? listTickets(wanted).catch(() => null) : null
  const events = await listEvents()
  if (events.length === 0)
    return (
      <section className="flex max-w-xl flex-col gap-3 pt-6">
        <h1 className="text-3xl font-extrabold">Welcome! Let’s set up your first event</h1>
        <p className="text-[1.0625rem] text-muted">Create the event to get its ticket list and QR codes.</p>
        <Link
          href="/admin/events"
          className="mt-2 flex h-12 w-fit items-center rounded-2xl bg-accent px-5 font-bold text-accent-ink hover:bg-accent-hover"
        >
          Create an event
        </Link>
      </section>
    )
  const event = events.find((e) => e.name === wanted) ?? events.find((e) => e.status === 'open') ?? events[0]
  const tickets = (event.name === wanted && (await early)) || (await listTickets(event.name))
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
          <h1 className="text-2xl font-extrabold wrap-anywhere">{event.name}</h1>
          <p className="text-sm text-muted">
            {[event.venue, event.status === 'open' ? 'open for scanning' : 'closed, so changes are off'].filter(Boolean).join(', ')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <ScannerShare />
          <a
            href={`/api/export?event=${encodeURIComponent(event.name)}`}
            className="flex h-10 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3.5 text-[0.9375rem] font-semibold transition-colors duration-200 hover:bg-soft"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
            </svg>
            Download list
          </a>
          <EventPicker events={pickableEvents(events, event.name)} value={event.name} />
        </div>
      </div>
      <Desk key={event.name} event={event.name} tickets={tickets} readOnly={event.status === 'closed'} categories={event.categories} tables={event.tables} room={event.room} owner={staff.owner} />
    </>
  )
}
