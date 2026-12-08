import { currentStaff } from '@/lib/guard'
import { seatingGuests } from '@/lib/seating'
import { getEvent, listTickets } from '@/lib/store'
import type { SeatingData } from '@/lib/types'

/** Read-only seating map for the scanner: tables plus named guests (name and table id; ticket left blank). Any signed-in staff. */
export async function GET(request: Request) {
  if (!(await currentStaff())) return Response.json({ error: 'Sign in first' }, { status: 401 })
  const event = new URL(request.url).searchParams.get('event') ?? ''
  try {
    const [e, tickets] = await Promise.all([getEvent(event), listTickets(event)])
    if (!e) return Response.json({ error: 'Event not found' }, { status: 404 })
    // No ticket numbers: a volunteer could look up a name and type its number in at the door.
    const data: SeatingData = { tables: e.tables, room: e.room, guests: seatingGuests(tickets).map((g) => ({ ...g, ticket: '' })) }
    return Response.json(data)
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 503 })
  }
}
