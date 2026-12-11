import type { RaffleBg, RaffleColors } from './raffleBg'

export type Role = 'admin' | 'scanner'

/** Who is signed in. `owner`: signed in with the super admin passcode. `signedInAt`: when (ms), to sign out people removed later. */
export type Staff = { name: string; role: Role; owner?: true; signedInAt?: number }

/** A ticket category inside one event, e.g. Kids: letter K, tickets K0001 to K0300. */
export type Category = { name: string; letter: string; from: string; to: string }

/** An extra guest column the admin named (Phone, Table no.). Values live in Ticket.extra under `id`, so renaming keeps them. */
export type GuestColumn = { id: string; name: string }

/** How big the floor plan is, in rooms: 1 × 1 is the normal plan; extended up to 3 rooms across (w) and down (h), in half steps. */
export type Room = { w: number; h: number }

/** A table (or the stage) on the event's floor plan. x and y are the table's centre in rooms: 0-1 on a normal plan, up to the Room's w and h on an extended one. A stage is named 'Stage' with 0 seats. */
export type SeatTable = { id: string; name: string; shape: 'round' | 'long' | 'stage'; seats: number; x: number; y: number; angle?: 0 | 45 | 90 | 135 }
/** What the scanner phone keeps about a seated guest: name, ticket number and table id only. */
export type SeatGuest = { ticket: string; name: string; tableId: string }
export type SeatingData = { tables: SeatTable[]; guests: SeatGuest[]; room?: Room }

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
  /** Extra guest columns, after Name. */
  columns: GuestColumn[]
  /** Tables on the floor plan. */
  tables: SeatTable[]
  /** The floor plan's size (extended or not); always set when read from the database. */
  room?: Room
}

export type Ticket = {
  ticket: string
  name: string
  info: string
  notes: string
  /** Values of the event's extra columns, by column id. */
  extra: Record<string, string>
  /** Id of the table this guest sits at; '' when not seated. */
  tableId: string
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
  /** The guest's table name, when seated. */
  table?: string
  checkedInAt?: string
  checkedInBy?: string
  /** Set when this name holds several tickets: how many of them are checked in. */
  group?: { total: number; here: number }
  /** The event's check-ins after this scan, when check_in counted them (the door's counter, without another request). */
  eventCheckedIn?: number
  /** Sent with "Add the letter": the event's ticket type letters, for a phone loaded before the event was split. */
  letters?: string[]
}

/** A raffle draw. Removed: taken out of the raffle (not shown, can't be drawn again). */
export type RaffleWinner = { id: number; ticket: string; name: string; showName: boolean; removed: boolean; drawnAt: string; drawnBy?: string }

/** An event's raffle: winners newest first, how many checked-in tickets are still in the draw, and how many checked in.
 *  checkedIn and drawnBy are missing until schema.sql is run again after they were added. */
export type RaffleState = { left: number; checkedIn?: number; winners: RaffleWinner[]; background?: RaffleBg | null; colors?: RaffleColors | null }
