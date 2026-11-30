import { guestTemplateCsv, ticketsCsv } from '@/lib/csv'
import { noShows } from '@/lib/display'
import { currentStaff } from '@/lib/guard'
import { getEvent, listTickets } from '@/lib/store'

/** Admin download of an event's tickets as CSV (opens in Excel or Google Sheets): all, no-shows, or a blank guest-list template. */
export async function GET(request: Request) {
  const staff = await currentStaff()
  if (staff?.role !== 'admin') return new Response('Admins only', { status: 403 })
  const params = new URL(request.url).searchParams
  const event = params.get('event') ?? ''
  const [e, tickets] = await Promise.all([getEvent(event), listTickets(event)]) // both need only the name
  if (!e) return new Response('Event not found', { status: 404 })
  const kind = params.get('only') === 'noshow' ? 'no-shows' : params.get('template') ? 'guest list template' : 'tickets'
  const body = kind === 'no-shows' ? ticketsCsv(noShows(tickets), e.categories, e.columns) : kind === 'tickets' ? ticketsCsv(tickets, e.categories, e.columns) : guestTemplateCsv(tickets, e.columns)
  const csv = '﻿' + body // BOM so Excel reads names with accents correctly
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${event.replace(/[^A-Za-z0-9 -]/g, '')} ${kind}.csv"`,
    },
  })
}
