# Carapace

The website for **Carapace**: security audits and fixes for businesses, built on two engines:
**Caliper** (measure; [source-available](https://github.com/4aru5h/caliper)) and **Crucible** (fix; in-house).

A static site: Vite and plain TypeScript, no framework, one self-hosted family (Host Grotesk) plus the
system monospace for real terminal output. Set like a Swiss engineering report: white, black and one electric
blue that marks what is exposed. A lens shows the bot's view under the hero (touch screens get a switch); a
pinned scroll scene measures, seals and rechecks a sample shop's shell. Everything is HTML and CSS underneath,
so every page reads in full with scripts off. One serverless function sends booking requests by email.

## Run it

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # type-checks, then builds dist/
npm run serve      # serves dist/ on http://127.0.0.1:4174 with vercel.json's headers
```

## Deploy on Vercel

Import the repository in Vercel. `vercel.json` sets the framework (Vite), the build command and `dist/`,
so there is nothing to configure. For the custom domain, add `carapace.4aru5h.in` to the project and point
a `CNAME` for `carapace` at `cname.vercel-dns.com`.

### Booking email

`/api/book` sends each request to `audit@4aru5h.in` through [Resend](https://resend.com). Set these in the Vercel
project, under Environment Variables:

| Variable | What |
|---|---|
| `RESEND_API_KEY` | Required. Without it the form says it couldn't send and offers email instead |
| `BOOKING_FROM` | Optional. Defaults to `Carapace website <website@4aru5h.in>`; the domain must be verified in Resend |

The function checks the origin, caps the size and has a hidden field for bots. It has no rate limit of its own:
add a Vercel firewall rule on `/api/book` if it gets abused.

`vercel.json` also sends the security headers: a strict Content-Security-Policy (`script-src 'self'`,
`style-src 'self'`, no inline code; the JSON-LD block is data), HSTS, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy,
Permissions-Policy, COOP and CORP, and a year-long immutable cache for hashed assets.

## Checking it

`npm run serve`, then audit it with Caliper (it is our own site, so the authorization is ours):

```sh
caliper scan http://127.0.0.1:4174 --authorized-by "<your name>" --auth-ref "Own site"
```

The hero quotes `public/self-check.json`, which comes from a scan of the live site. Refresh it after a deploy:

```sh
caliper scan https://carapace.4aru5h.in --authorized-by "<your name>" --auth-ref "Own site" -o self.caliper.json
node scripts/self-check.mjs self.caliper.json <path to caliper>
```

## Layout

| Path | What |
|---|---|
| `index.html`, `book.html`, ... | One file per page. `<!-- include name -->` pulls in a partial |
| `partials/` | Header, footer, booking form and drawer, the sample explorer, head tags, the two plates |
| `vite.config.ts` | Fills the partials, and builds the JSON-LD from the questions on the page |
| `api/book.ts` | The booking function |
| `src/styles.css` | Tokens, the grid, every section; reduced-motion rules at the end |
| `src/ui.ts` | Phone menu, the bar's colour and current link, the rules' highlight, the estimate printing, the closing shell |
| `src/booking.ts` | The drawer, sending the form, the email fallback |
| `src/proof.ts` | The sample tabs and the ledger check that runs in the browser |
| `src/fx/hero.ts` | The lens and the bot's view under it |
| `src/fx/shell.ts` | The carapace: geometry, findings and the three ways it is drawn |
| `src/fx/specimen.ts` | The pinned process: measured, sealed, proven, driven by scroll |
| `src/motion.ts` | Shared helpers: reduced motion, visible-only animation, canvas sizing, colours |
| `brand/` | The mark: `carapace-mark.svg` (black and blue), `-reversed` (on black), `-mono`, and `-small` (the 4-line cut used for the favicon) |
| `scripts/mark.mjs` | Draws the mark and writes `brand/` and `public/favicon.svg` |
| `scripts/raster.mjs` | Renders the PNG icons and `og.png` from the mark and the authorization PDF, with headless Chrome or Edge |
| `public/samples/` | A fictional audit's real output. Its numbers are quoted in `index.html`, `partials/proof.html`, `src/fx/specimen.ts` and `src/fx/shell.ts`, so change them together |
| `scripts/docs/` | The authorization template; `raster.mjs` prints it to `public/` |
| `public/` | Favicon, icons, share card (`og.png`), manifest, `security.txt`, `robots.txt`, `sitemap.xml` |
| `scripts/serve.mjs` | A local server that applies `vercel.json`'s headers |
