# Settings (color theme) and raffle backgrounds

Agreed with the user 2026-12-11. They asked to build straight after the questions, so there was no separate doc review.

## Settings page
- Opens from the name card at the bottom of the admin sidebar. On phones, a gear button in the header opens it. Super admin only: others see a plain name card and get /denied if they open the page directly.
- Color theme for everyone: one of the ready-made themes, or Custom (a main color for buttons and highlights, plus a dark color for headings and panels).
- Custom: the app works out the text color on buttons and the hover color. It warns, without blocking, when a color would be hard to read.
- Saved in a `settings` table (key `theme`). The root layout reads it through a cache that is cleared on save, and writes the colors as CSS variables, so every page (admin, scanner, raffle display) follows.
- Light/dark stays where it is today, chosen per device. The theme changes the brand colors in both modes.
- Added on request (settings row `app`, src/lib/settings.ts; read through the same cache as the theme, and by client components through SettingsProvider):
  - Look: church name (in place of "Q-Pass"), a logo upload (bucket `branding`, shrunk to a 512 px PNG; the raffle screen shows it too), one of 5 fonts, Larger text (root font size 112.5%; every text size is in rem so all of it grows).
  - Door: sound and vibration switches, how long a red result stays (2–15 s, default 5), an optional scanner headline.
  - Raffle: the headline over the winner, spin length (short 0.7×, normal, long 1.2×, capped by raffle_draw's 6 s guard), and whether "Show winner's name" starts on.
- The Q-Pass mark keeps fixed lime colors whatever the theme. An uploaded logo replaces it.

## Raffle background, one per event
- Set from the admin Raffle page: a "Background" button opens a picker with a live preview.
- Choices: default (today's look), a solid color, a pattern (confetti, dots, stripes, glow) in a chosen color, or the user's own image.
- Images: the browser shrinks the image to 1920 px wide as a JPEG under 1 MB, then uploads it to the public Supabase Storage bucket `raffle-backgrounds`. Replacing or clearing an image deletes the old file.
- Stored as `events.raffle_bg` (jsonb). `raffle_state` returns it, so the projector, which polls every second, picks up a change on its own.
- Image framing (added on request): "Fill the screen" with a zoom slider (100–300%) and drag (or arrow keys) to choose the part shown, or "Show whole image" with a chosen color around it. It's saved as `framing` inside `raffle_bg`, so you can change it without uploading again.
- Colors per event, in the same picker (the user chose per event over Settings): text, number boxes and numbers. Saved in `events.raffle_colors`; any color left unset follows the app theme. They're applied as the stage's CSS variables (`--hero-ink`/`--hero-muted`, `--accent`, `--accent-ink`), so the stage code didn't change. There's a warning when the numbers and boxes are too close in color.
- A dark layer sits over any custom background so the white text and the reels stay readable.

## Approaches
- Images in Supabase Storage (chosen) vs. images stored in the database. Storage keeps the database small and serves the image fast. The cost is a bucket created in schema.sql.

## Known limits
- Deleting an event leaves its image file in Storage. That's harmless and can be tidied up later.
