import { currentStaff } from '@/lib/guard'
import { typedTicketProblem } from '@/lib/categories'
import { normalizeTicket } from '@/lib/qr'
import { checkIn, getEvent } from '@/lib/store'
import type { ScanOutcome } from '@/lib/types'

/**
 * One scan from the door phone. A plain request, not a server action: server actions run one at a time per page,
 * so one hung scan on weak Wi-Fi used to hold up every scan after it.
 */
export async function POST(request: Request) {
  const staff = await currentStaff()
  if (!staff) return Response.json({ error: 'Sign in first' }, { status: 401 })
  const { event, value, method, by, at } = (await request.json().catch(() => ({}))) as Record<string, unknown>
  if (typeof event !== 'string' || typeof value !== 'string' || (method !== 'QR' && method !== 'manual'))
    return Response.json({ error: 'Bad scan' }, { status: 400 })
  // A scan saved offline is sent later, maybe after someone else signed in on that phone; `by` keeps the original
  // scanner's name. Names are typed at sign-in and never verified, so this trusts nothing new; the role stays the session's.
  const who = { ...staff, name: (typeof by === 'string' && by.trim().slice(0, 60)) || staff.name }
  // When the phone made the scan, for "Only on the event's date": a scan saved offline may arrive the next day.
  // The phone's clock is trusted like `by`, but only up to 3 days back and never ahead; otherwise it is now.
  const t = typeof at === 'string' ? Date.parse(at) : NaN
  const scannedAt = new Date(t > Date.now() - 3 * 86_400_000 && t < Date.now() + 60_000 ? t : Date.now())
  try {
    if (method === 'QR') return Response.json(await checkIn({ payload: value, event, staff: who, method, scannedAt }))
    const ticket = normalizeTicket(value)
    if (!ticket) return Response.json({ result: 'not_found', message: 'Type a ticket number, like 0057' } satisfies ScanOutcome)
    const outcome = await checkIn({ payload: null, event, ticket, staff: who, method, scannedAt })
    // A bare number that isn't found may be on an event with categories (A57 or K57): ask for the letter.
    // Looked up only then, so ordinary typed scans stay one database trip.
    if (outcome.result === 'not_found' && !/^[A-Z]/.test(ticket)) {
      const e = await getEvent(event)
      const problem = e && typedTicketProblem(e, ticket)
      if (problem) return Response.json({ ...outcome, message: problem, letters: e.categories.map((c) => c.letter) } satisfies ScanOutcome)
    }
    return Response.json(outcome)
  } catch (e) {
    return Response.json({ error: (e as Error).message || 'Couldn’t save' }, { status: 503 })
  }
}
