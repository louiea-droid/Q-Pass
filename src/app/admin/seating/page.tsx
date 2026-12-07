import Link from 'next/link'
import { requireStaff } from '@/lib/guard'
import { pickableEvents } from '@/lib/display'
import { listEvents, listTickets } from '@/lib/store'
import EventPicker from '../EventPicker'
import SeatingPlan from './SeatingPlan'

export default async function SeatingPage({ searchParams }: PageProps<'/admin/seating'>) {
  await requireStaff('admin')
  const { event: wanted } = await searchParams
  // Asked for by name: its tickets load alongside the event list, not after it.
  const early = typeof wanted === 'string' && wanted ? listTickets(wanted).catch(() => null) : null
  const events = await listEvents()
  if (events.length === 0)
    return (
      <section className="flex max-w-xl flex-col gap-3 pt-2">
        <h1 className="text-2xl font-extrabold">No seating yet</h1>
        <p className="text-[15px] text-muted">Create an event first. Then you can lay out its tables here.</p>
        <Link href="/admin/events" className="flex h-10 w-fit items-center rounded-lg bg-primary px-4 text-[15px] font-bold text-primary-ink hover:bg-primary-hover">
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
          <h1 className="text-2xl font-extrabold">Seating</h1>
          <p className="text-sm text-muted">{event.name}. Drag tables to where they are in the room, then click one to seat guests.</p>
        </div>
        <EventPicker events={pickableEvents(events, event.name)} value={event.name} />
      </div>
      <SeatingPlan key={event.name} event={event.name} tables={event.tables} tickets={tickets} />
    </>
  )
}
