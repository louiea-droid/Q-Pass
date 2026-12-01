// Records the two help videos by driving the real app: public/help/{admin,volunteer}.{mp4,jpg}
// Needs the app running (npm run dev). Uses a throwaway event "Demo Fest", deleted again at the end.
//   npm run tutorials            both videos
//   npm run tutorials -- admin   just the admin video
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import QRCode from 'qrcode'

const ROOT = path.resolve(import.meta.dirname, '../..')
// FAST=1 skips the reading pauses while fixing the script; its drafts go to a temp folder, never public/help.
const FAST = !!process.env.FAST
const OUT = FAST ? mkdtempSync(path.join(tmpdir(), 'qpass-drafts-')) : path.join(ROOT, 'public/help')
const BASE = process.env.BASE_URL ?? 'http://localhost:3000'
const EVENT = 'Demo Fest'
const ADMIN_NAME = 'Demo Admin'
const VOLUNTEER_NAME = 'Demo Volunteer'
const ONLY = process.argv[2]

const env = Object.fromEntries(
  readFileSync(path.join(ROOT, '.env.local'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim().replace(/^(["'])(.*)\1$/, '$2')]), // KEY="value" works too
)
for (const k of ['ADMIN_PASSCODE', 'SCANNER_PASSCODE', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']) if (!env[k]) throw new Error(`${k} is missing from .env.local`)

// --- Supabase (only to check the schema and to clean up the demo) ---
const SB = env.SUPABASE_URL.replace(/\/(rest\/v1)?\/?$/, '') + '/rest/v1/'
const sb = async (p, method = 'GET') => {
  const r = await fetch(SB + p, { method, headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` } })
  if (!r.ok) throw new Error(`Supabase ${method} ${p}: ${r.status} ${await r.text()}`)
  return method === 'GET' ? r.json() : null
}
const ev = encodeURIComponent(EVENT)
// People are unique by name_key (trimmed, lowercased; src/lib/team.ts), so match on that like the app does.
const people = `name_key=in.(${encodeURIComponent([ADMIN_NAME, VOLUNTEER_NAME].map((n) => `"${n.toLowerCase()}"`).join(','))})`
/** Removes the demo. Each delete runs even if another fails. */
async function cleanup() {
  const r = await Promise.allSettled([sb(`log?event=eq.${ev}`, 'DELETE').then(() => sb(`events?name=eq.${ev}`, 'DELETE')), sb(`people?${people}`, 'DELETE')])
  for (const x of r) if (x.status === 'rejected') console.error('Cleanup failed, remove Demo Fest by hand:', x.reason.message)
}
/** A "Demo Fest" or demo person already there may be someone's real data: only clear it when told to. */
async function leftovers() {
  const found = [...(await sb(`events?select=name&name=eq.${ev}`)), ...(await sb(`people?select=name&${people}`))]
  if (found.length && !process.env.CLEAN)
    throw new Error(`Found ${found.map((x) => `"${x.name}"`).join(', ')} in the database already. If it's left over from an earlier recording, run again with CLEAN=1 to delete it. Otherwise rename it first.`)
}

async function preflight() {
  try {
    await fetch(`${BASE}/signin`)
  } catch {
    throw new Error(`The app isn’t answering at ${BASE}. Start it first: npm run dev`)
  }
  try {
    await sb('events?select=categories,columns&limit=1')
    await sb('people?select=name&limit=1')
  } catch (e) {
    // PostgREST: 400 = unknown column, 404 = unknown table. Anything else (bad key, no network) is its own problem.
    if (/: (400|404) /.test(e.message)) throw new Error('The database is out of date. Run supabase/schema.sql in Supabase (SQL Editor), then try again.')
    throw e
  }
}

// --- On-screen captions and a visible pointer, injected into every page ---
const OVERLAY = ({ big, event }) => {
  // Only the demo is ever on screen: the scanner starts on it, other events' cards are hidden,
  // and a title card covers the moment after sign-in when the app would show the real Desk.
  try { localStorage.setItem('tac-scan-event', event) } catch {}
  const css = `
    a[href^="/admin/events/"]:not([href="/admin/events/${encodeURIComponent(event)}"]){display:none!important}
    nextjs-portal{display:none!important}
    #tut-cover{position:fixed;inset:0;z-index:2147483646;pointer-events:none;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:24px;
      background:linear-gradient(135deg,#0f3d2e,#1d6b4a 55%,#9be15d);color:#fff;font:800 ${big ? 54 : 34}px/1.15 system-ui,sans-serif}
    #tut-cover:empty{display:none}
    #tut-cover:not(:empty)~#tut-cap,#tut-cover:not(:empty)~#tut-dot{display:none}
    #tut-cover small{display:block;margin-top:14px;font-weight:600;font-size:.42em;opacity:.85}`
    + `
    #tut-cap{position:fixed;left:50%;${big ? 'bottom:28px' : 'top:84px'};transform:translateX(-50%);z-index:2147483647;max-width:calc(100% - 24px);
      background:rgba(15,18,30,.88);color:#fff;font:700 ${big ? 34 : 21}px/1.3 system-ui,sans-serif;padding:${big ? '16px 30px' : '12px 18px'};
      border-radius:16px;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.35);pointer-events:none;transition:opacity .25s}
    #tut-cap:empty{opacity:0}
    #tut-dot{position:fixed;left:-100px;top:-100px;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;z-index:2147483647;pointer-events:none;
      background:rgba(255,196,0,.55);border:3px solid #ffb300;transition:left .5s ease,top .5s ease,transform .15s}
    #tut-dot.tap{transform:scale(.6)}`
  const add = () => {
    if (document.getElementById('tut-cap')) return
    const s = document.createElement('style')
    s.textContent = css
    const cap = Object.assign(document.createElement('div'), { id: 'tut-cap', textContent: sessionStorage.getItem('tut-cap') ?? '' })
    const dot = Object.assign(document.createElement('div'), { id: 'tut-dot' })
    const xy = sessionStorage.getItem('tut-dot')?.split(',')
    if (xy) Object.assign(dot.style, { transition: 'none', left: xy[0] + 'px', top: xy[1] + 'px' })
    const cover = Object.assign(document.createElement('div'), { id: 'tut-cover', innerHTML: sessionStorage.getItem('tut-cover') ?? '' })
    document.documentElement.append(s, cover, cap, dot)
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add)
  else add()
  new MutationObserver(add).observe(document, { childList: true, subtree: true })
}

// Every pause is stretched by PACE so there's time to read along. Raise it if the videos feel rushed.
const PACE = 1.5
const wait = (page, ms) => page.waitForTimeout(FAST ? Math.min(ms, 150) : ms * PACE)
async function caption(page, text, ms = 3000) {
  await page.evaluate((t) => {
    sessionStorage.setItem('tut-cap', t)
    const el = document.getElementById('tut-cap')
    if (el) el.textContent = t
  }, text)
  if (ms) await wait(page, ms)
}
/** Full-screen title card (HTML), or '' to lift it. It stays up across page loads. */
async function cover(page, html, ms = 0) {
  await page.evaluate((h) => {
    sessionStorage.setItem('tut-cover', h)
    const el = document.getElementById('tut-cover')
    if (el) el.innerHTML = h
  }, html)
  if (ms) await wait(page, ms)
}
/** Open an admin page on the demo event. */
const open = (page, p) => page.goto(`${BASE}${p}${p.includes('?') ? '&' : '?'}event=${ev}`)

/** Glide the pointer to an element, press it. */
async function point(page, locator) {
  await locator.scrollIntoViewIfNeeded()
  const b = await locator.boundingBox()
  if (!b) throw new Error(`Not visible: ${locator}`)
  const x = Math.round(b.x + b.width / 2), y = Math.round(b.y + b.height / 2)
  await page.evaluate(([x, y]) => {
    const d = document.getElementById('tut-dot')
    sessionStorage.setItem('tut-dot', `${x},${y}`)
    if (d) Object.assign(d.style, { transition: '', left: x + 'px', top: y + 'px' })
  }, [x, y])
  await wait(page, 600)
}
async function tap(page, locator) {
  await point(page, locator)
  await page.evaluate(() => document.getElementById('tut-dot')?.classList.add('tap'))
  await locator.click()
  await wait(page, 150)
  await page.evaluate(() => document.getElementById('tut-dot')?.classList.remove('tap'))
  await wait(page, 500)
}
async function type(page, locator, text) {
  await tap(page, locator)
  await locator.fill('')
  await locator.pressSequentially(text, { delay: FAST ? 10 : 120 })
  await wait(page, 400)
}

/** Signs in. `then` is the title card shown from the moment of the click: after sign-in the app lands on
 *  its default event (a real one), so the card must already be up when the redirect arrives. */
async function signIn(page, name, passcode, then) {
  await page.goto(`${BASE}/signin`)
  await caption(page, 'Sign in with your name and the team passcode', 1200)
  await type(page, page.getByPlaceholder('e.g. Maria'), name)
  await type(page, page.getByPlaceholder('Team passcode'), passcode)
  const button = page.getByRole('button', { name: 'Start checking in' })
  await point(page, button)
  await cover(page, then)
  await button.click()
}
/** Point at a menu link, then open that page on the demo event. */
async function nav(page, label, p) {
  await point(page, page.getByRole('link', { name: label }).first())
  await open(page, p)
}

// --- Admin video ---
async function adminFlow(page) {
  await page.goto(`${BASE}/signin`)
  await cover(page, 'Running an event<small>Q-Pass for admins</small>', 2500)
  await cover(page, '')
  await signIn(page, ADMIN_NAME, env.ADMIN_PASSCODE, 'Step 1<small>Create the event</small>')
  await page.waitForURL((u) => !u.pathname.startsWith('/signin'), { timeout: 30000 })
  await page.goto(`${BASE}/admin/events`)
  await wait(page, 1500)
  await cover(page, '')
  await caption(page, 'Events: make a new event here', 1500)
  const newEvent = page.getByRole('button', { name: /new event|create your first event/i })
  if (await newEvent.count()) await tap(page, newEvent.first())
  await type(page, page.getByLabel('Event name'), EVENT)
  await caption(page, 'The name is printed in every QR code, so pick it carefully', 1800)
  await type(page, page.locator('input[name="venue"]'), 'Main Hall')

  await caption(page, 'Adults and kids? Give each its own ticket type', 1200)
  await tap(page, page.getByRole('button', { name: '+ Add ticket type' }))
  const typeRows = page.locator('fieldset').filter({ hasText: 'Ticket types' })
  await type(page, typeRows.getByLabel('Name').nth(0), 'Adults')
  await type(page, typeRows.getByLabel('From').nth(0), '1')
  await type(page, typeRows.getByLabel('To').nth(0), '50')
  await type(page, typeRows.getByLabel('Name').nth(1), 'Kids')
  await type(page, typeRows.getByLabel('From').nth(1), '1')
  await type(page, typeRows.getByLabel('To').nth(1), '20')
  await caption(page, 'Adults get A0001 to A0050, kids K0001 to K0020', 2000)

  await caption(page, 'Need more about each guest? Add your own column', 1000)
  await tap(page, page.getByRole('button', { name: '+ Add column' }))
  await type(page, page.getByPlaceholder('Column name').first(), 'Phone')
  await tap(page, page.getByRole('button', { name: /create event/i }))
  await page.getByText(EVENT).first().waitFor({ timeout: 20000 })
  await caption(page, 'Done. Demo Fest is ready')

  await cover(page, 'Step 2<small>Give out tickets</small>', 2200)
  await open(page, '/admin/tickets')
  await cover(page, '')
  await caption(page, 'Tickets: type a name next to a ticket to give it out', 1200)
  const firstName = page.getByRole('row').filter({ hasText: 'A0001' }).getByRole('cell').nth(0)
  await tap(page, firstName)
  await page.keyboard.type('Maria Cruz', { delay: FAST ? 10 : 120 })
  await page.keyboard.press('Enter')
  await caption(page, 'It saves by itself', 1800)

  await caption(page, 'For a family, use Give tickets', 800)
  await tap(page, page.getByRole('button', { name: /give tickets/i }).first())
  const dialog = page.getByRole('dialog').last()
  await type(page, dialog.getByRole('textbox').first(), 'The Santos Family')
  await type(page, dialog.getByPlaceholder(/like a12/i).first(), 'A10-14')
  await caption(page, 'A dash gives a run of tickets: A10 to A14', 1800)
  await tap(page, dialog.getByRole('button', { name: /^give/i }).last())
  await caption(page, 'Five tickets, one family. The scanner shows how many of them are in')

  await cover(page, 'Step 3<small>Print the QR codes</small>', 2200)
  await open(page, '/admin/qr')
  await cover(page, '')
  await caption(page, 'QR codes: one section per ticket type', 2200)
  await caption(page, 'Download them all as a zip and print them on the tickets')

  await cover(page, 'Step 4<small>On event day</small>', 2000)
  await open(page, '/admin')
  await cover(page, '')
  await caption(page, 'Open the Desk: arrivals show here, live', 1800)
  await tap(page, page.getByRole('button', { name: /share scanner/i }).first())
  await caption(page, 'Share scanner: volunteers scan this with their phone and sign in', 3200)
  await page.keyboard.press('Escape')
  await wait(page, 600)

  await caption(page, 'Someone without their ticket? Find them and check them in by hand', 1000)
  const search = page.getByRole('searchbox').or(page.getByPlaceholder(/search|name or ticket/i)).first()
  await type(page, search, 'Maria')
  await tap(page, page.getByRole('button', { name: /^check in /i }).first())
  await caption(page, 'Let someone in by mistake? Undo it', 1000)
  await tap(page, page.getByRole('button', { name: /^undo check-in/i }).first())
  await caption(page, 'It asks first, so nobody is undone by accident', 1400)
  await tap(page, page.getByRole('dialog').getByRole('button', { name: /undo check-in/i }).last())
  await wait(page, 1500)

  await cover(page, 'Step 5<small>After the event</small>', 2000)
  await page.goto(`${BASE}/admin/events/${ev}`)
  await cover(page, '')
  await caption(page, 'The event page: who came, when they arrived, and the no-shows', 3200)
  await caption(page, 'After the event, close it here so no more tickets scan', 1000)
  await tap(page, page.getByRole('button', { name: 'More actions' }).first())
  await point(page, page.getByText('Close event…').first())
  await wait(page, 1500)
  await page.keyboard.press('Escape')
  await caption(page, 'That’s it. Tap ? any time for help', 2500)
}

// --- Volunteer video ---
async function volunteerFlow(page, context) {
  await page.goto(`${BASE}/signin`)
  await cover(page, 'Scanning at the door<small>Q-Pass for volunteers</small>', 2500)
  await cover(page, '')
  await caption(page, 'Scan the code an admin shows you, or open the link you were sent', 2200)
  await signIn(page, VOLUNTEER_NAME, env.SCANNER_PASSCODE, 'Scanning<small>Demo Fest</small>')
  await page.waitForURL((u) => u.pathname.startsWith('/scan'), { timeout: 30000 })
  await wait(page, 1200)
  await cover(page, '')
  await caption(page, 'Check the event at the top. The phone remembers it', 400)
  await point(page, page.getByRole('combobox').first())
  await wait(page, 1800)
  await caption(page, 'Point the camera at the QR code. It scans by itself', 400)
  const result = (text) => page.locator('section').getByText(text, { exact: true }).first()
  await result('Checked in').waitFor({ timeout: 30000 })
  await caption(page, 'Green “Checked in” means let them in', 0)
  await result('Already scanned').waitFor({ timeout: 30000 })
  await caption(page, 'Red means stop. Read why: this ticket was already used', 3400)

  const typeTicket = async (t) => {
    const field = page.getByPlaceholder(/ticket/i).last()
    if (!(await field.isVisible())) await tap(page, page.getByRole('button', { name: 'Type a ticket number' }).first())
    await type(page, field, t)
    await page.keyboard.press('Enter')
  }
  await caption(page, 'Code won’t scan? Type the number printed on the ticket', 800)
  await typeTicket('7')
  await caption(page, 'A number alone gets “Add the letter”', 3000)
  await typeTicket('K7')
  await result('Checked in').waitFor()
  await caption(page, 'K7, with its letter: checked in', 2600)

  await context.setOffline(true)
  await caption(page, 'Internet dropped? Keep scanning', 800)
  await typeTicket('A20')
  await caption(page, 'Amber “Saved offline” means let them in. It sends when the phone is back online', 3600)
  await context.setOffline(false)
  await wait(page, 2500)
  await caption(page, 'Stuck? Tap ? for help, or ask an admin', 2500)
}

// --- Fake camera: blank, then ticket A0002's QR code from 8 s to 15 s after the scanner opens (green, then red
//     "Already scanned" 5 s later), then blank again so it isn't scanned during the typed steps ---
async function fakeCamera(dir) {
  const png = path.join(dir, 'qr.png')
  await QRCode.toFile(png, `${EVENT}-A0002`, { width: 360, margin: 2 })
  const y4m = path.join(dir, 'camera.y4m')
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-i', png, '-t', '240', '-r', '4',
    '-vf', "pad=640:480:(ow-iw)/2:(oh-ih)/2:color=white,drawbox=enable='lt(t,8)+gt(t,15)':color=0xd8d8d8:t=fill,scale=320:240,format=yuv420p", y4m])
  return y4m
}

// --- Video + music → MP4 and a poster ---
function encode(webm, name, dir) {
  if (FAST) console.log(`Draft in ${OUT}`)
  const secs = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', webm]).toString())
  const wav = path.join(dir, `${name}.wav`)
  execFileSync('node', [path.join(import.meta.dirname, 'music.mjs'), wav, String(Math.ceil(secs))])
  const mp4 = path.join(dir, `${name}.mp4`)
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, '-i', wav, '-filter:a', 'volume=0.35',
    '-c:v', 'libx264', '-crf', '26', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', mp4])
  const mb = statSync(mp4).size / 1e6
  console.log(`${name}.mp4: ${secs.toFixed(0)} s, ${mb.toFixed(1)} MB`)
  if (mb > 15) throw new Error(`${name}.mp4 is over 15 MB`)
  copyFileSync(mp4, path.join(OUT, `${name}.mp4`))
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '3', '-i', mp4, '-frames:v', '1', '-q:v', '3', path.join(OUT, `${name}.jpg`)])
}

async function record(name, flow, { browser, viewport, mobile, dir }) {
  const vdir = path.join(dir, name)
  const context = await browser.newContext({
    viewport,
    isMobile: mobile,
    hasTouch: mobile,
    permissions: ['camera'],
    recordVideo: { dir: vdir, size: viewport }, // a bigger size doesn't scale the page up, it just pads it
  })
  context.setDefaultTimeout(10000)
  await context.addInitScript(OVERLAY, { big: !mobile, event: EVENT })
  const page = await context.newPage()
  try {
    await flow(page, context)
  } catch (e) {
    await page.screenshot({ path: path.join(dir, `${name}-failed.png`) }).catch(() => {})
    throw e
  } finally {
    await context.close()
  }
  encode(path.join(vdir, readdirSync(vdir)[0]), name, dir)
}

const dir = mkdtempSync(path.join(tmpdir(), 'qpass-tutorials-'))
mkdirSync(OUT, { recursive: true })
await preflight()
await leftovers()
await cleanup()
process.once('SIGINT', async () => {
  console.error('Stopped. Removing the demo…')
  await cleanup()
  process.exit(130)
})
let failed = false
try {
  const camera = await fakeCamera(dir)
  const browser = await chromium.launch({
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${camera}`],
  })
  try {
    // The admin video creates Demo Fest, which the volunteer video then scans.
    await record('admin', adminFlow, { browser, viewport: { width: 1280, height: 800 }, mobile: false, dir })
    if (ONLY !== 'admin') await record('volunteer', volunteerFlow, { browser, viewport: { width: 390, height: 844 }, mobile: true, dir })
  } finally {
    await browser.close()
  }
} catch (e) {
  failed = true
  console.error(e)
  console.error(`Screenshots and recordings kept in ${dir}`)
} finally {
  await cleanup()
  console.log('Demo Fest and the demo people removed.')
}
if (!failed) rmSync(dir, { recursive: true, force: true })
process.exitCode = failed ? 1 : 0
