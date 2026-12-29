# Bug reports (dev and alpha builds)

The pause menu has a **Reportar un error** button in the dev server (`npm run dev`) and in alpha builds
(`npm run build:alpha`). A plain `npm run build` (the release) has no button. Code: `src/app/bug-report.ts` and
`src/app/BugReport.tsx`; the runtime's `report()` gives the state and the screenshot.

## What a report carries

- The tester's comment and, optionally, their name or email.
- A screenshot of the game view at the moment they paused (JPEG, at most about 30 KB, without the HUD).
- The state: area, floor, position, view direction, sanity, flashlight charge, hiding, the shadow's state, the guard,
  notes read, legends awake, the key, garage seed, quality preset, worst frame, triangles, GPU.
- The build (version and commit, `+dirty` with uncommitted changes), the URL with its debug parameters, browser and
  screen size, and the last 15 errors and warnings the page logged.

## How it is sent

The game is a static export with no server, so the email goes through a third-party service.

1. **EmailJS (with the screenshot).** Free plan: 200 emails a month, requests up to 50 KB (the screenshot is shrunk to
   fit; if a send fails with it, the game tries once more without it). The recipient is set in the EmailJS template, so
   no address is in the code.
2. **The tester's mail app (fallback, text only).** Used while EmailJS is not set up: a `mailto:` link to the address
   in `NEXT_PUBLIC_REPORT_TO` with the comment and the state written in (cut to about 1800 characters). A mail link
   cannot attach a file, so the form offers **Descargar captura** to save the screenshot and attach it by hand.
3. Neither set up: the form says reports are not configured.

## Setting up EmailJS

1. Create an account at emailjs.com.
2. **Email Services → Add New Service → Gmail**, connect the account that should receive the reports. Note the
   **Service ID**.
3. **Email Templates → Create New Template**:
   - **To Email:** the address that receives the reports.
   - **Subject:** `[Mallnesia {{channel}} {{build}}] Reporte de error`
   - **Content:** `{{message}}` is enough: it carries the comment, the tester's name and the whole state as text.
     If its lines run together in the email, wrap it: `<div style="white-space: pre-wrap">{{message}}</div>`. (The
     parts are also sent on their own, for a template that wants them apart: `{{comment}}`, `{{contact}}`,
     `{{state}}`, `{{channel}}`, `{{build}}`; and `{{name}}`, `{{email}}`, `{{title}}` fill the default template.)
   - **Attachments → Add Attachment → Variable Attachment:** parameter name `screenshot`, file name
     `captura.jpg`, content type JPEG. Without this the email arrives without the picture. (A third-party review says
     the free plan sends no attachments; if the dashboard refuses it, the screenshot needs a paid plan.)
   - Save and note the **Template ID**.
4. **Account → General:** copy the **Public Key**.
5. Put the three ids in `EMAILJS` at the top of `src/app/bug-report.ts`. They are public by design (anyone could read
   them from the page), so they can be committed. In **Account → Security** you can limit the domains allowed to use
   them (localhost and the itch.io page).

## The mailto fallback's address

Set it in `.env.local` (not committed) before running or building:

```
NEXT_PUBLIC_REPORT_TO=you@example.com
```

## Builds

- `npm run dev`: reports on (channel `dev`).
- `npm run build:alpha`: reports on (channel `alpha`), for testers.
- `npm run build`: reports off (channel `release`).
