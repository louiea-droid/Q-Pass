'use client'

import { useId, useRef, useState } from 'react'

type Topic = { q: string; steps: string[] }

const SCANNING: Topic[] = [
  {
    q: 'Scan a ticket',
    steps: [
      'Pick the event from the list at the top. The phone remembers it next time.',
      'Point at the QR code. It scans by itself.',
      'Green “Checked in” means let them in.',
      'Red means stop. Read the reason. Scanning starts again by itself after a few seconds, or tap “Next person”.',
    ],
  },
  {
    q: 'What the red results mean',
    steps: [
      '“Already scanned”: someone already came in with this ticket. Don’t let them in yet. Ask an admin.',
      '“Wrong event”: check that the event at the top is the right one.',
      '“Not valid”: the code isn’t a Q-Pass ticket. Ask an admin.',
      '“Event closed”: an admin closed check-in. Ask them to reopen it.',
    ],
  },
  {
    q: 'The code won’t scan',
    steps: [
      'Use the flashlight button if it’s dark, and flatten creased paper.',
      'Still nothing? Tap “Type a ticket number” and type the number printed on the ticket.',
      'If the ticket has a letter, type it too, like K57. A number on its own gets “Add the letter”.',
    ],
  },
  {
    q: 'Find a guest’s table',
    steps: ['Tap “Find a table” under the scan buttons. Search a name or ticket number, or tap a table to see who sits there.'],
  },
  {
    q: 'The internet dropped',
    steps: [
      'Keep scanning. An amber “Saved offline” card means let them in.',
      'The scans are sent once the phone is back online. Closed the page? Open the scanner again and they go then.',
    ],
  },
]

const ADMIN: Topic[] = [
  {
    q: 'Find a page on a phone',
    steps: [
      'The bar at the bottom has Desk, Tickets and Scanner.',
      'Tap More for QR codes, Floor plan, Raffle and Events (and Team, for the owner). Tap anywhere else to close it.',
      'On a computer, every page is in the menu down the left side.',
    ],
  },
  {
    q: 'Set up an event',
    steps: [
      'Go to Events, type the name, date, venue and ticket numbers, then tap “Create event”.',
      'Ticket numbers can be any whole numbers, like 1 to 500 or 10000 to 12000. An event can have up to 10,000 tickets.',
      'Choose the name carefully. It’s printed inside every QR code, so it can’t be changed later.',
    ],
  },
  {
    q: 'Adults and kids tickets (ticket types)',
    steps: [
      'When you create the event, tap “+ Add ticket type” and give each type a name, a letter and its numbers, like Adults A0001 to A1000 and Kids K0001 to K0300.',
      'Already made the event? On its page, tap ⋯ then “Split into ticket types”. Your tickets keep their names and check-ins, but QR codes downloaded before the split stop working, so download them again. Split before the event, not while people are scanning.',
      'A ticket type’s letter can’t change, because it’s printed in its QR codes. Its name can, under “Edit details”.',
    ],
  },
  {
    q: 'Add or remove tickets',
    steps: [
      'Open the event on Events and tap “Edit details”. Pick Add or Remove and type how many.',
      'Tickets are added or removed at the end. For example, adding 50 to 0001–1000 adds 1001–1050.',
      'Only tickets with no name and no check-in can be removed.',
      'No longer need a ticket type? Tap “Delete type” next to it, then Save. It works only when none of its tickets has a name or a check-in, and one type must stay. Its printed tickets stop working.',
      'After adding, download the new tickets’ QR codes on QR codes. Type the range in the search, like 1001-1050.',
    ],
  },
  {
    q: 'Extra guest columns (phone, table…)',
    steps: [
      'Every guest has a Name and a Note. Need more, like an address or phone? Under “Edit details” → “Guest columns”, tap “+ Add column”. Up to 10 per event.',
      'The columns show on Tickets and in the CSV download and upload.',
      'Removing a column asks first, then deletes what was typed in it for every guest.',
    ],
  },
  {
    q: 'Give out tickets',
    steps: [
      'For one person, find their ticket number in the table, click the Name cell and type their name.',
      'For a family or several tickets, use “Give tickets”: type the name and the ticket numbers. A dash adds a run, like 10-14.',
      'Have a guest list? Use “Import names” to bring it in from a file.',
    ],
  },
  {
    q: 'Edit names and notes',
    steps: [
      'Click any cell in the table to change it. A dash (—) means it’s empty.',
      'Press Enter or click away to save. Esc undoes what you typed.',
      'A note too long for its cell opens in a bigger box. Shift+Enter starts a new line.',
    ],
  },
  {
    q: 'Seat guests at tables',
    steps: [
      'On Floor plan, add round or long tables and drag them to where they are in the room. Add a Stage to show the front.',
      'Click a table to see who sits there. The panel at the side shows its guests (✕ takes them off), its name, seats and shape, Rotate for long tables, and Delete.',
      'Not seated lists everyone with a name and no table. Tickets under one name (a family) are one row. Open a table on the map and click Add, or drag the row onto a table. The whole family sits there, even if the table goes over its seats.',
      'To move someone already seated, search their name in Not seated and click Move here. Search one ticket number to move just that person out of a family.',
      'Search a guest’s name to find their table.',
      'Out of space? Under the map, tap “Extend right” or “Extend down” to add half a room. Tables keep their size; drag the empty floor to move around the map. “Shrink” takes the space back once no table stands in it.',
      'A table can take more guests than seats. It then shows in red, like 11/10.',
      'The Desk and the scanner show each guest’s table. On the Desk, tap a guest’s Table tag to see it on the floor plan, or search a table number to list who sits there.',
    ],
  },
  {
    q: 'Print the QR codes',
    steps: [
      'On QR codes, download one ticket’s code, or all of them as a zip file to print.',
      'Events with ticket types get a section, and a zip, per type.',
    ],
  },
  {
    q: 'Get volunteers scanning',
    steps: [
      'Tap “Share scanner”. Volunteers scan that QR code with their phone and sign in with the scanner passcode shown there.',
      'Their phones must be on the same network as this computer unless Q-Pass is online.',
    ],
  },
  {
    q: 'Check someone in by hand, or undo it',
    steps: [
      'On the Desk, search by name or ticket number and tap “Check in”.',
      'Let someone in by mistake? Open ⋯ next to their name and choose Undo check-in.',
    ],
  },
  {
    q: 'Run the raffle',
    steps: [
      'Go to Raffle (on a phone, it’s under More). Only guests who checked in are in the draw: one entry per ticket, and every ticket has the same chance.',
      'On the laptop connected to the projector, tap “Open display screen”, then “Full screen”. Using another computer? Tap “Copy link” and open it there, signed in as an admin.',
      'Turn “Show winner’s name” on or off, then tap “Draw a winner”. The numbers spin and stop on the winner. The name shows only once they stop, on the screen and on Raffle.',
      'Each winner leaves the draw, so nobody wins twice. You can draw from a phone or a laptop.',
      'Winner not in the room? “Redraw” puts their ticket back and draws again straight away. “Remove” takes them out of the raffle. “Put back” returns a removed ticket to the draw.',
      'Pressed Draw by mistake? “Undo last draw” puts the ticket back, and the screen goes back to waiting.',
      'Practice draws stay in the Winners list. Undo them before the event.',
      'Want a different look on the screen? Tap “Background & colors” on Raffle. Pick a color, a pattern or your own picture (drag it to move it, slide to zoom), and the colors of the text and numbers. Each event keeps its own.',
    ],
  },
  {
    q: 'Settings',
    steps: [
      'Tap your name at the bottom of the menu, or the gear at the top on a phone.',
      'Door: the beep and buzz on each scan, how long a red result stays on screen, and a line of welcome at the top of the scanner.',
      'Raffle: the word over the winner, how long the numbers spin, and whether “Show winner’s name” starts on.',
      'Changes apply to everyone once you tap “Save for everyone”.',
      'The super admin also sets the app’s colors, the church name and logo, the font and larger text.',
    ],
  },
  {
    q: 'After the event',
    steps: [
      'On Events, close the event so no more tickets can be scanned. You can reopen it later.',
      'The event page shows who came, when they arrived, and the no-shows.',
    ],
  },
  {
    q: 'Team (owner only)',
    steps: [
      'Signing in with the super admin passcode adds a Team page: everyone who has signed in.',
      'Remove someone who no longer helps. They’re signed out, and their check-ins still count.',
    ],
  },
]

// Common questions: one short answer each. Door ones are for everyone; admins also get theirs.
const FAQ_DOOR: Topic[] = [
  { q: 'A guest lost their ticket', steps: ['Send them to an admin at the desk. The admin finds them by name and checks them in by hand.'] },
  { q: 'Can two people come in on one ticket?', steps: ['No. Each ticket lets in one person. A second scan shows “Already scanned”.'] },
  { q: 'Does scanning work without internet?', steps: ['Yes. Keep scanning; the scans are sent once the phone is back online.'] },
  { q: 'I got signed out', steps: ['A sign-in lasts 12 hours. Sign in again with the passcode you were given.'] },
]
const FAQ_ADMIN: Topic[] = [
  { q: 'Who can win the raffle?', steps: ['Only guests who checked in at the door. Each ticket is one entry, so someone holding three tickets has three chances.'] },
  { q: 'Is the raffle draw fair?', steps: ['Yes. The server picks at random from every checked-in ticket still in the draw, and each has the same chance. No phone or laptop decides it.'] },
  { q: 'Can the same ticket win twice?', steps: ['No. A winner leaves the draw. Only Redraw, Undo or Put back returns a ticket to it.'] },
  { q: 'Why does the event I picked stay picked?', steps: ['Each browser remembers the event you last picked and opens every page on it. Pick another from the list at the top to switch.'] },
  { q: 'Can I change the app’s colors or name?', steps: ['Yes, if you’re the super admin: Settings has ready-made color themes or your own, and the church name, logo and font. Light or dark mode is the sun/moon button; each person picks their own.'] },
  { q: 'Can I rename an event?', steps: ['No. The name is printed inside every QR code. You can change its date, venue and details under “Edit details”.'] },
  { q: 'Which pages need internet?', steps: ['Everything except scanning: the Desk, Tickets, Floor plan and Raffle load live from the database.'] },
  { q: 'What do volunteers see?', steps: ['Only the scanner. Its “Find a table” shows guests’ names and tables, never ticket numbers, notes or other details.'] },
]

type Video = { title: string; src: string; poster: string }
const VOLUNTEER_VIDEO: Video = { title: 'Watch: scanning at the door', src: '/help/volunteer.mp4', poster: '/help/volunteer.jpg' }
const ADMIN_VIDEO: Video = { title: 'Watch: running an event', src: '/help/admin.mp4', poster: '/help/admin.jpg' }

/** Volunteers get the door video; admins get theirs first, then the door one. */
export const helpVideos = (admin: boolean): Video[] => (admin ? [ADMIN_VIDEO, VOLUNTEER_VIDEO] : [VOLUNTEER_VIDEO])

/** Topics whose question or steps contain every word typed (any case). */
export function matchTopics(topics: Topic[], query: string): Topic[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return topics
  return topics.filter((t) => {
    const text = `${t.q} ${t.steps.join(' ')}`.toLowerCase()
    return words.every((w) => text.includes(w))
  })
}

/** "?" button that opens the how-tos. Admins see everything; volunteers see the door help and door questions only. */
export default function HelpButton({ admin = false }: { admin?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  // Its own ids: computers and phones each mount a Help button (sidebar and header), and ids must be unique.
  const id = useId()
  const [query, setQuery] = useState('')
  const groups: [string, Topic[]][] = admin
    ? [['Common questions', [...FAQ_ADMIN, ...FAQ_DOOR]], ['Running an event', ADMIN], ['At the door', SCANNING]]
    : [['At the door', SCANNING], ['Common questions', FAQ_DOOR]]
  const found = groups.map(([title, topics]) => [title, matchTopics(topics, query)] as const).filter(([, t]) => t.length)
  const searching = query.trim() !== ''
  const sectionId = (title: string) => `${id}-${title.replace(/\s+/g, '-')}`
  const jump = (title: string) => document.getElementById(sectionId(title))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const chip = 'h-8 shrink-0 cursor-pointer rounded-full border border-line-strong px-3 text-[0.8125rem] font-semibold text-muted transition-colors duration-200 hover:bg-soft hover:text-ink'

  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        aria-label="Help"
        title="Help"
        className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border border-line-strong bg-surface text-lg font-extrabold text-ink transition-colors duration-200 hover:bg-soft"
      >
        ?
      </button>
      {/* Native modal <dialog>: traps focus, Esc closes. A tap on the dimmed backdrop closes too. */}
      <dialog
        ref={ref}
        aria-labelledby={`${id}-title`}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        // Closing the box stops a playing video, so its music doesn't carry on unseen.
        onClose={(e) => e.currentTarget.querySelectorAll('video').forEach((v) => v.pause())}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-surface p-0 text-ink whitespace-normal shadow-2xl backdrop:bg-black/50 open:flex"
      >
        {/* Stays in place while the topics scroll: title, search and the section shortcuts. */}
        <div className="flex shrink-0 flex-col gap-3 border-b border-line px-4 pt-4 pb-3 sm:px-5">
          <div className="flex items-center justify-between gap-3">
            <h2 id={`${id}-title`} className="text-lg font-extrabold">
              Help
            </h2>
            <form method="dialog">
              <button aria-label="Close help" className="grid size-10 cursor-pointer place-items-center rounded-full text-muted hover:bg-soft hover:text-ink">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </form>
          </div>
          <label className="relative block">
            <span className="sr-only">Search help</span>
            <svg className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search help, like “raffle” or “offline”"
              className="h-11 w-full rounded-xl border border-line-strong bg-paper pr-3 pl-10 text-[0.9375rem] placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
            />
          </label>
          {!searching && (
            <nav aria-label="Help sections" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 scrollbar-none">
              {groups.map(([title]) => (
                <button key={title} type="button" onClick={() => jump(title)} className={chip}>
                  {title}
                </button>
              ))}
              <button type="button" onClick={() => jump('Videos')} className={chip}>
                Videos
              </button>
            </nav>
          )}
        </div>

        <div className="flex flex-col gap-6 overflow-y-auto p-4 sm:p-5">
          {found.length === 0 && (
            <p className="py-6 text-center text-[0.9375rem] text-muted">
              Nothing matches “{query.trim()}”. Try another word, or{' '}
              <button type="button" onClick={() => setQuery('')} className="cursor-pointer font-semibold text-ink underline underline-offset-4">
                clear the search
              </button>
              .
            </p>
          )}
          {found.map(([title, topics]) => (
            <section key={title} id={sectionId(title)} aria-labelledby={`${sectionId(title)}-h`} className="flex scroll-mt-2 flex-col gap-2">
              <h3 id={`${sectionId(title)}-h`} className="flex items-baseline justify-between text-sm font-bold text-muted">
                {title}
                <span className="text-xs font-semibold">{topics.length}</span>
              </h3>
              {topics.map((t) => (
                // Searching opens every match, so the answer shows without another tap.
                <details key={t.q} open={searching || undefined} className="group rounded-xl border border-line transition-colors duration-200 open:border-line-strong open:bg-soft/50">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 font-semibold [&::-webkit-details-marker]:hidden">
                    {t.q}
                    <svg className="shrink-0 text-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </summary>
                  {t.steps.length === 1 ? (
                    <p className="px-4 pb-4 text-[0.9375rem] leading-relaxed text-muted">{t.steps[0]}</p>
                  ) : (
                    <ol className="flex flex-col gap-2 px-4 pb-4 text-[0.9375rem] leading-relaxed text-muted">
                      {t.steps.map((s, i) => (
                        <li key={s} className="flex gap-3">
                          <span aria-hidden="true" className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-soft text-[0.6875rem] font-bold text-ink">
                            {i + 1}
                          </span>
                          <span className="min-w-0">{s}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </details>
              ))}
            </section>
          ))}
          {!searching && (
            <section id={sectionId('Videos')} aria-labelledby={`${sectionId('Videos')}-h`} className="flex scroll-mt-2 flex-col gap-2">
              <h3 id={`${sectionId('Videos')}-h`} className="text-sm font-bold text-muted">
                Videos
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {helpVideos(admin).map((v) => (
                  <figure key={v.src} className="flex flex-col gap-1.5">
                    {/* preload="none": nothing downloads until someone presses play. */}
                    <video controls playsInline preload="none" poster={v.poster} src={v.src} className="aspect-video w-full rounded-xl border border-line bg-black object-contain" />
                    <figcaption className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-semibold">{v.title.replace('Watch: ', '')}</span>
                      <a href={v.src} download className="text-xs font-semibold text-muted underline underline-offset-4 hover:text-ink">
                        Download
                      </a>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}
        </div>
      </dialog>
    </>
  )
}
