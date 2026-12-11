import Link from 'next/link'
import { pickedEvent, requireStaff } from '@/lib/guard'
import { pickableEvents } from '@/lib/display'
import { listEvents, listTickets } from '@/lib/store'
import EventPicker from '../EventPicker'
import SeatingPlan from './SeatingPlan'

export default async function SeatingPage({ searchParams }: PageProps<'/admin/seating'>) {
  await requireStaff('admin')
  const wanted = await pickedEvent(searchParams)
  // Asked for by name: its tickets load alongside the event list, not after it.
  const early = typeof wanted === 'string' && wanted ? listTickets(wanted).catch(() => null) : null
  const events = await listEvents()
  if (events.length === 0)
    return (
      <section className="flex max-w-xl flex-col gap-3 pt-2">
        <h1 className="text-2xl font-extrabold">No seating yet</h1>
        <p className="text-[0.9375rem] text-muted">Create an event first. Then you can lay out its tables here.</p>
        <Link href="/admin/events" className="flex h-10 w-fit items-center rounded-lg bg-accent px-4 text-[0.9375rem] font-bold text-accent-ink hover:bg-accent-hover">
          Create an event
        </Link>
      </section>
    )
  const event = events.find((e) => e.name === wanted) ?? events.find((e) => e.status === 'open') ?? events[0]
  const tickets = (event.name === wanted && (await early)) || (await listTickets(event.name))
  // SeatingPlan draws the header: its seated count changes as guests are seated.
  return (
    <SeatingPlan
      key={event.name}
      event={event.name}
      tables={event.tables}
      room={event.room}
      tickets={tickets}
      // A key: this element is made here, on the server, and SeatingPlan puts it beside its own children.
      picker={<EventPicker key="picker" events={pickableEvents(events, event.name)} value={event.name} />}
    />
  )
}
