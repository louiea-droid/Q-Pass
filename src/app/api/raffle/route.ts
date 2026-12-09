import { currentStaff } from '@/lib/guard'
import { getEvent, raffleState } from '@/lib/store'

/** The raffle's winners and how many are left in the draw. Polled by the Raffle page and the display screen. */
export async function GET(request: Request) {
  const staff = await currentStaff()
  if (staff?.role !== 'admin') return Response.json({ error: 'Admins only' }, { status: 401 })
  const event = new URL(request.url).searchParams.get('event') ?? ''
  try {
    const [e, state] = await Promise.all([getEvent(event), raffleState(event)])
    if (!e) return Response.json({ error: 'Event not found' }, { status: 404 })
    return Response.json(state)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 503 })
  }
}
