import Link from 'next/link'
import { requireStaff } from '@/lib/guard'
import { listEvents } from '@/lib/store'
import RaffleScreen from './RaffleScreen'

export const metadata = { title: 'Raffle · Q-Pass' }

/** The raffle's display screen for the projector: nothing but the draw. Opened from Raffle on a signed-in laptop. */
export default async function RaffleDisplay({ searchParams }: PageProps<'/raffle'>) {
  await requireStaff('admin')
  const { event: wanted } = await searchParams
  const events = await listEvents()
  const event = events.find((e) => e.name === wanted) ?? events.find((e) => e.status === 'open') ?? events[0]
  if (!event)
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-lg font-semibold">There’s no event to draw from yet.</p>
        <Link href="/admin/events" className="font-bold underline">Create an event</Link>
      </main>
    )
  return <RaffleScreen event={event.name} />
}
