'use client'

import { useId, useRef } from 'react'

type Topic = { q: string; steps: string[] }

const SCANNING: Topic[] = [
  {
    q: 'Scan a ticket',
    steps: [
      'Pick the event from the list at the top. The phone remembers it next time.',
      'Point at the QR code. It scans by itself.',
      'Green “Checked in” means let them in.',
      'Red means stop. Read the reason. Scanning starts again by itself after 5 seconds, or tap “Next person”.',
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

type Video = { title: string; src: string; poster: string }
const VOLUNTEER_VIDEO: Video = { title: 'Watch: scanning at the door', src: '/help/volunteer.mp4', poster: '/help/volunteer.jpg' }
const ADMIN_VIDEO: Video = { title: 'Watch: running an event', src: '/help/admin.mp4', poster: '/help/admin.jpg' }

/** Volunteers get the door video; admins get theirs first, then the door one. */
export const helpVideos = (admin: boolean): Video[] => (admin ? [ADMIN_VIDEO, VOLUNTEER_VIDEO] : [VOLUNTEER_VIDEO])

/** "?" button that opens the how-tos. Admins see everything; volunteers see the scanning help only. */
export default function HelpButton({ admin = false }: { admin?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  // Its own id: computers and phones each mount a Help button (sidebar and header), and ids must be unique.
  const titleId = useId()
  const groups: [string, Topic[]][] = admin ? [['Running an event', ADMIN], ['At the door', SCANNING]] : [['At the door', SCANNING]]
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        aria-label="Help"
        title="Help"
        className="grid size-10 shrink-0 place-items-center rounded-full border border-line-strong bg-surface text-lg font-extrabold text-ink transition-colors duration-200 hover:bg-soft"
      >
        ?
      </button>
      {/* Native modal <dialog>: traps focus, Esc closes. A tap on the dimmed backdrop closes too. */}
      <dialog
        ref={ref}
        aria-labelledby={titleId}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        // Closing the box stops a playing video, so its music doesn't carry on unseen.
        onClose={(e) => e.currentTarget.querySelectorAll('video').forEach((v) => v.pause())}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-ink whitespace-normal shadow-2xl backdrop:bg-black/50"
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-line bg-surface px-5 py-4">
          <h2 id={titleId} className="text-lg font-extrabold">
            How to use Q-Pass
          </h2>
          <form method="dialog">
            <button aria-label="Close help" className="grid size-10 place-items-center rounded-full text-2xl leading-none hover:bg-soft">
              ×
            </button>
          </form>
        </div>
        <div className="flex flex-col gap-5 p-5">
          {helpVideos(admin).map((v) => (
            <section key={v.src} className="flex flex-col gap-2">
              <h3 className="text-sm font-bold text-muted">{v.title}</h3>
              {/* preload="none": nothing downloads until someone presses play. */}
              <video controls playsInline preload="none" poster={v.poster} src={v.src} className="max-h-[60dvh] w-full rounded-xl border border-line bg-black object-contain" />
              <a href={v.src} download className="self-start text-sm font-semibold text-ink underline underline-offset-4 hover:text-muted">
                Download video
              </a>
            </section>
          ))}
          {groups.map(([title, topics]) => (
            <section key={title} className="flex flex-col gap-2">
              {admin && <h3 className="text-sm font-bold text-muted">{title}</h3>}
              {topics.map((t) => (
                <details key={t.q} className="group rounded-xl border border-line open:bg-soft/50">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
                    {t.q}
                    <span aria-hidden="true" className="text-muted transition-transform duration-200 group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <ul className="flex list-disc flex-col gap-1.5 pr-4 pb-4 pl-9 text-[15px] text-muted">
                    {t.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </details>
              ))}
            </section>
          ))}
        </div>
      </dialog>
    </>
  )
}
