export type Role = 'admin' | 'scanner'

export type Staff = { name: string; role: Role }

/** A ticket category inside one event, e.g. Kids: letter K, tickets K-0001 to K-0300. */
export type Category = { name: string; letter: string; from: string; to: string }

export type EventInfo = {
  name: string
  date: string
  venue: string
  details: string
  ticketFrom: string
  ticketTo: string
  status: 'open' | 'closed'
  /** Empty for a plain event (tickets 0001…); otherwise tickets are A-0001, K-0001… */
  categories: Category[]
}

export type Ticket = {
  ticket: string
  name: string
  info: string
  notes: string
  checkedInAt: string
  checkedInBy: string
  method: '' | 'QR' | 'manual'
}

export type LogResult =
  | 'checked_in'
  | 'already_checked_in'
  | 'not_found'
  | 'wrong_event'
  | 'event_closed'
  | 'undone'

export type LogEntry = {
  time: string
  event: string
  ticket: string
  result: LogResult
  staffRole: string
  staffName: string
  method: 'QR' | 'manual'
}

export type ScanOutcome = {
  result: LogResult
  ticket?: string
  name?: string
  /** The ticket's category name (Kids), for events with categories. */
  category?: string
  message: string
  checkedInAt?: string
  checkedInBy?: string
  /** Set when this name holds several tickets: how many of them are checked in. */
  group?: { total: number; here: number }
}
