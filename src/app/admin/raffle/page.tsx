import Link from 'next/link'
import { pickedEvent, requireStaff } from '@/lib/guard'
import { pickableEvents } from '@/lib/display'
import { listEvents, raffleState } from '@/lib/store'
import type { RaffleState } from '@/lib/types'
import EventPicker from '../EventPicker'
import Raffle from './Raffle'

export default async function RafflePage({ searchParams }: PageProps<'/admin/raffle'>) {
  await requireStaff('admin')
  const wanted = await pickedEvent(searchParams)
  const events = await listEvents()
  if (events.length === 0)
    return (
      <section className="flex max-w-xl flex-col gap-3 pt-6">
        <h1 className="text-3xl font-extrabold">Raffle</h1>
        <p className="text-[1.0625rem] text-muted">Create an event first. Its checked-in guests go into the draw.</p>
        <Link href="/admin/events" className="mt-2 flex h-12 w-fit items-center rounded-2xl bg-accent px-5 font-bold text-accent-ink hover:bg-accent-hover">
          Create an event
        </Link>
      </section>
    )
  const event = events.find((e) => e.name === wanted) ?? events.find((e) => e.status === 'open') ?? events[0]
  let initial: RaffleState | undefined
  let problem = ''
  try {
    initial = await raffleState(event.name)
  } catch (e) {
    problem = (e as Error).message
  }
  const picker = <EventPicker events={pickableEvents(events, event.name)} value={event.name} />
  if (!problem) return <Raffle key={event.name} event={event.name} initial={initial} picker={picker} />
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Raffle</h1>
        {picker}
      </div>
      <p role="alert" className="rounded-xl bg-note p-4 text-[0.9375rem] text-note-ink">
        {problem}
      </p>
    </>
  )
}
