# Tutorial videos in Help

## Why
Volunteers and admins learn Q-Pass faster by watching it than by reading. The help box (the "?" button) should offer a short video for each role, with a download button so people can watch offline or share it before event day. The written help is also out of date and gets refreshed.

## Goals
- **Volunteer video** (about 1 min, phone-sized screen): open the scanner link, sign in with your name and the scanner passcode, pick the event, scan a real QR code and get green "Checked in", scan it again and get red "Already used", type a ticket number by hand (K57, and a number alone gives "Add the letter"), use the flashlight, see "Saved offline".
- **Admin video** (about 2–3 min, laptop-sized screen): sign in, create an event with ticket types (Adults/Kids) and a guest column, give tickets (one name, then a family with `10-14`), download QR codes, the Desk (Share scanner, hand check-in, Undo), the event page report, then close the event.
- In the help box: a "Watch the video" player at the top (volunteers see only theirs; admins see both, admin first) plus a "Download video" link.
- The help text updated to match today's app.

## Non-goals
- No voiceover, music or translations.
- No video host (YouTube etc.). The files ship with the app.

## Anti-goals
- Real attendee names or data in the video.
- Leftover "Demo Fest" data or a "Demo" person on the Team list after recording.
- Help that gets heavy to open: the videos only load when someone presses play (`preload="none"`).

## Approaches
1. **Scripted screen recording with captions (picked).** A Playwright script drives the real app and records it; ffmpeg turns it into MP4 and adds a caption per step. The scanner gets a fake camera showing a real ticket QR. Re-run after UI changes.
2. Screenshot slideshow. Simpler, but nothing moves, so scanning doesn't look real.
3. The user screen-records by hand. Real phones, but it's manual work every time the app changes.

## Decisions
- Recorded against the real Supabase on a throwaway event **"Demo Fest"**, deleted when recording finishes (approved by user). Demo sign-in names are removed from the Team list too.
- Files: `public/help/volunteer.mp4`, `public/help/admin.mp4` (H.264, about 5–15 MB each), plus a poster image for each.
- The script lives at `scripts/record-tutorials.mjs` and reads the passcodes from `.env.local`. It is run by hand, not in CI.
- Captions are burned into the video, so they also show in downloaded copies.

## Left to the builder
- Exact caption wording (plain, short, like the current help text).
- Pacing, the fake-camera setup, and how captions are timed.
