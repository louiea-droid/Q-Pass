import { currentStaff } from '@/lib/guard'
import { countCheckedIn, getEvent } from '@/lib/store'

/** Live "N checked in" for the scanner header. Any signed-in staff. The event check and the count run together. */
export async function GET(request: Request) {
  if (!(await currentStaff())) return Response.json({ error: 'Sign in first' }, { status: 401 })
  const event = new URL(request.url).searchParams.get('event') ?? ''
  try {
    const [e, checkedIn] = await Promise.all([getEvent(event), countCheckedIn(event)])
    if (!e) return Response.json({ error: 'Event not found' }, { status: 404 })
    return Response.json({ checkedIn })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 503 })
  }
}
