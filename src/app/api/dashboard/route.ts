import { currentStaff, removals } from '@/lib/guard'
import { getDashboard, getEvent } from '@/lib/store'
import { withoutRemoved } from '@/lib/team'

export async function GET(request: Request) {
  const staff = await currentStaff()
  if (staff?.role !== 'admin') return Response.json({ error: 'Admins only' }, { status: 401 })
  const event = new URL(request.url).searchParams.get('event') ?? ''
  try {
    // Polled by the Desk: the event check, the numbers and the removed list are asked for at the same time.
    const [e, d, removed] = await Promise.all([getEvent(event), getDashboard(event), removals()])
    if (!e) return Response.json({ error: 'Event not found' }, { status: 404 })
    // People the super admin removed from the Team list leave "Check-ins by person" too (the totals keep their scans).
    return Response.json({ ...d, perStaff: withoutRemoved(d.perStaff, removed) })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 503 })
  }
}
