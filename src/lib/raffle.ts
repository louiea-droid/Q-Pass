import { headline } from './display'
import type { RaffleWinner } from './types'

/** The winner on the projector: the newest draw that wasn't removed. Winners come newest first. */
export const onScreen = (winners: RaffleWinner[]) => winners.find((w) => !w.removed)

/** The draws that count, newest first, each with its draw number (removed winners don't count). */
export function numbered(winners: RaffleWinner[]) {
  const live = winners.filter((w) => !w.removed)
  return live.map((w, i) => ({ ...w, n: live.length - i }))
}

/**
 * What the display does with fresh data. `shown`: the winner id it last showed, null for none,
 * undefined before its first load (a reload shows the current winner stopped, never re-spins it).
 * Undo or Remove takes the winner off: the screen goes back to waiting, it doesn't bring back an older winner.
 */
export function displayStep(shown: number | null | undefined, latest: RaffleWinner | undefined): 'spin' | 'show' | 'idle' | 'stay' {
  if (shown === undefined) return latest ? 'show' : 'idle'
  if ((latest?.id ?? null) === shown) return 'stay'
  return latest && latest.id > (shown ?? 0) ? 'spin' : 'idle'
}

/** Name when the admin chose to show it and the ticket has one; otherwise "Ticket 0057". */
export const screenName = (w: RaffleWinner) => (w.showName ? headline(w) : `Ticket ${w.ticket}`)

/** A0057 → letter A (a fixed tile) and the digits that spin. */
export function reelParts(ticket: string) {
  const [, letter = '', digits = ''] = /^([A-Z]?)(\d+)$/.exec(ticket) ?? []
  return { letter, digits: [...digits].map(Number) }
}
