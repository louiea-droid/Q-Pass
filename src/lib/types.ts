export type Role = 'admin' | 'scanner'

/** Who is signed in. `owner`: signed in with the super admin passcode. `signedInAt`: when (ms), to sign out people removed later. */
export type Staff = { name: string; role: Role; owner?: true; signedInAt?: number }

/** A ticket category inside one event, e.g. Kids: letter K, tickets K0001 to K0300. */
export type Category = { name: string; letter: string; from: string; to: string }

/** An extra guest column the admin named (Phone, Table no.). Values live in Ticket.extra under `id`, so renaming keeps them. */
export type GuestColumn = { id: string; name: string }

export type EventInfo = {
  name: string
  date: string
  venue: string
  details: string
  ticketFrom: string
  ticketTo: string
  status: 'open' | 'closed'
  /** Empty for a plain event (tickets 0001…); otherwise tickets are A0001, K0001… */
  categories: Category[]
  /** Extra guest columns, after Name and Address. */
  columns: GuestColumn[]
}

export type Ticket = {
  ticket: string
  name: string
  info: string
  notes: string
  /** Values of the event's extra columns, by column id. */
  extra: Record<string, string>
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
  message: string
  checkedInAt?: string
  checkedInBy?: string
  /** Set when this name holds several tickets: how many of them are checked in. */
  group?: { total: number; here: number }
  /** The event's check-ins after this scan, when check_in counted them (the door's counter, without another request). */
  eventCheckedIn?: number
  /** Sent with "Add the letter": the event's ticket type letters, for a phone loaded before the event was split. */
  letters?: string[]
}
