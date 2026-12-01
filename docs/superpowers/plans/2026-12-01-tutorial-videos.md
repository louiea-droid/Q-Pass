# Tutorial Videos in Help: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two captioned tutorial videos (volunteer and admin) with original background music, playable and downloadable from the "?" help box, plus refreshed help text.

**Architecture:** A Node script drives the real app with Playwright and records it. Captions are a DOM overlay injected into the page, so they're recorded in sync with no timing work. A second script synthesizes a music loop as WAV, and ffmpeg muxes video and music into MP4. `HelpButton.tsx` gains a `<video>` and a download link per role.

**Tech Stack:** Node 24, Playwright (new devDependency, Chromium already in the local cache), ffmpeg (installed, libx264 + aac), Next.js 16, Tailwind 4.

**Spec:** `docs/superpowers/specs/2026-12-01-tutorial-videos-design.md`

## Global Constraints
- No voiceover. Music is original (generated in code), upbeat, and sits under the video at a low level.
- Output: `public/help/volunteer.mp4`, `public/help/admin.mp4` (H.264 + AAC, `+faststart`), with posters `public/help/volunteer.jpg` and `public/help/admin.jpg`. Each MP4 must be 15 MB or less.
- Volunteer video: viewport 390x844. Admin video: 1280x800. Lengths are about 1 min and 2–3 min.
- Demo data only: event "Demo Fest", sign-in names "Demo Volunteer" and "Demo Admin". All of it is deleted at the end, even if recording fails (`finally`).
- Videos use `preload="none"`. Volunteers see only their video; admins see admin first, then volunteer.
- Copy is plain and short, in the same voice as the current help text. It uses today's names: "Desk", "ticket types", "Add the letter".

## Review Focus
- The recording crashes midway: Demo Fest and the demo people must still be removed (cleanup in `finally`, and also run at the start in case an earlier run left leftovers).
- The database schema isn't updated (the user hasn't run the new `schema.sql`): the script fails fast with "Run supabase/schema.sql first" before recording.
- Help box on a phone at 390px wide: the video fits the dialog width with no sideways scroll.
- Download on iPhone Safari: the `download` attribute is ignored there and the video opens instead. That's acceptable, and the link text still reads "Download video".
- The dev server isn't running: the script says to start it (`npm run dev`) instead of timing out.

---

### Task 1: Help box — videos and updated text

**Files:**
- Modify: `src/app/HelpButton.tsx`

**Interfaces:**
- Produces: the help box references `/help/volunteer.mp4`, `/help/admin.mp4`, `/help/volunteer.jpg`, `/help/admin.jpg` (created in Task 3).

- [ ] **Step 1:** At the top of the dialog body, show the admin video first (admins only), then the volunteer video:
  - Volunteer: title "Watch: scanning at the door", `/help/volunteer.mp4`, poster `/help/volunteer.jpg`.
  - Admin: title "Watch: running an event", `/help/admin.mp4`, poster `/help/admin.jpg`.
  - Each one gets a `<video controls playsInline preload="none" poster>` at full width and a "Download video" link with `download`.
- [ ] **Step 2:** Rewrite the stale topics to match the app on `main`:
  - Set up an event: ticket types (Adults A0001…, Kids K0001…, "+ Add ticket type"), guest columns, and "Split into ticket types".
  - Give tickets: the Address column and extra columns.
  - QR codes: one section per ticket type, and re-download after a split.
  - Scanner: a typed number needs its letter (K57); a number alone gets "Add the letter".
  - New admin topic "Team" (super admin only).
  - Check every claim against the current UI text with grep. Don't invent features.
- [ ] **Step 3:** Run `npx tsc --noEmit` and `npm test`. Expected: no type errors, and all tests pass.
- [ ] **Step 4:** Commit: `feat(help): tutorial videos and up-to-date how-tos`.

### Task 2: Music generator

**Files:**
- Create: `scripts/tutorials/music.mjs`

**Interfaces:**
- Produces: `node scripts/tutorials/music.mjs <out.wav> <seconds>` writes a 44.1 kHz 16-bit stereo WAV of that length. `--check` runs the self-check.

- [ ] **Step 1:** Write the self-check first (`--check`). Generate 4 s into memory and assert: the length is 4x44100 frames, the peak is ≤ 0.98, the RMS is > 0.05, and the last 0.5 s is quieter than the middle (a fade-out). Run it and confirm it fails.
- [ ] **Step 2:** Implement it with plain Node, using no dependencies. Upbeat electro-pop at about 118 BPM:
  - kick on every beat, off-beat hats, a clap on 2 and 4
  - a sidechained bass on I–V–vi–IV in C
  - an arpeggio lead that changes pattern every 8 bars so it doesn't loop dully
  - fade-in and fade-out, and a soft limiter
- [ ] **Step 3:** Run `node scripts/tutorials/music.mjs --check`. Expected: `music ok`.
- [ ] **Step 4:** Commit: `feat(tutorials): original background music generator`.

### Task 3: Recorder, recording, cleanup

**Files:**
- Create: `scripts/tutorials/record.mjs`
- Modify: `package.json` (devDependency `playwright`; script `"tutorials": "node scripts/tutorials/record.mjs"`)
- Create (output): `public/help/{volunteer,admin}.{mp4,jpg}`

**Interfaces:**
- Consumes: `music.mjs` (Task 2), and `.env.local` (`ADMIN_PASSCODE`, `SCANNER_PASSCODE`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`). The dev server must be running at `http://localhost:3000` (override with `BASE_URL`).

- [ ] **Step 1: Preflight.** If the app doesn't answer, print "Start the app first: npm run dev". If the schema is out of date, exit with "Run supabase/schema.sql in Supabase first". Then run `cleanup()`.
- [ ] **Step 2: `cleanup()`** via Supabase REST: delete Demo Fest's log rows, the Demo Fest event (tickets cascade), and the "Demo Volunteer" and "Demo Admin" rows in `people`. It runs at the start and in `finally`.
- [ ] **Step 3: Captions.** `caption(page, text)` injects or updates a fixed bottom bar (dark translucent, white, large text) and is re-applied after each navigation. `step(page, text, ms = 2500)` sets the caption, then waits so people can read it.
- [ ] **Step 4: Admin flow** (1280x800). Sign in as "Demo Admin".
  - Create "Demo Fest" with ticket types Adults (A, 1–50) and Kids (K, 1–20) and a guest column "Phone".
  - Give A0001 to one name, and A0010-14 to "The Santos Family" with Give tickets.
  - Show QR codes: the per-type sections and the zip button.
  - Desk: Share scanner, search, Check in, Undo.
  - Show the event page report.
  - Close the event, then reopen it.
- [ ] **Step 5: Fake camera.** Render the QR for Demo Fest A0002 using the app's own payload format from `src/lib/qr.ts`. Pad it to 640x480 white, convert it to `.y4m` with ffmpeg, and launch Chromium with the fake-camera flags.
- [ ] **Step 6: Volunteer flow** (390x844, mobile, touch).
  - Sign in as "Demo Volunteer" with the scanner passcode and pick Demo Fest.
  - Scan: green Checked in. Scan again: red Already used.
  - Type K5: checked in. Type 7 alone: "Add the letter".
  - Point out the flashlight.
  - Go offline, type a scan and show "Saved offline", then go back online.
- [ ] **Step 7: Encode.** Generate music for each video's length, mux with ffmpeg (H.264 crf 26, AAC 128k, music at 0.35 volume, `+faststart`) and take the poster frame. Delete the temp files.
- [ ] **Step 8:** Run `npm run tutorials`. Expected: both MP4s and JPGs exist, each MP4 is under 15 MB, and Demo Fest and the demo people are gone from Supabase.
- [ ] **Step 9:** Pull frames from each video and look at them: the captions are readable, the screens are correct, and nothing is cut off.
- [ ] **Step 10:** Commit: `feat(tutorials): recorder script and the two tutorial videos`.

### Task 4: Verify in the app
- [ ] Open the help box as admin at 1280px and at 390px, play both videos, and check that Download gives the file. As a volunteer, check that only the volunteer video shows. Run `npm test` and `npx next build`; both must pass.
