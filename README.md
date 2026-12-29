# Carapace

The website of [Carapace](https://www.carapacesystems.com), which audits the security of a business's website, email and network, fixes what it finds, and checks that the fix held. It is built on three engines:

- **Caliper** measures. Its [public edition](https://github.com/4aru5h/caliper-lite) is source-available.
- **Crucible** fixes. In-house.
- **Canopy** guards. In-house, and still in testing.

## What's interesting here

- **Written for two readers.** A switch in the hero changes the page between a version for a business owner and one for a developer.
- **A live 3D shell with no 3D library.** It is drawn in plain WebGL2 and TypeScript. The page still reads in full with scripts off, and under reduced motion each scene is a still.
- **Strict security headers.** The Content-Security-Policy allows no inline scripts or styles.
- **It is audited by its own product.** The page quotes a Caliper scan of the live site.

Built with Vite and plain TypeScript, with no framework.

## Run it

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # type-checks, then builds dist/
npm run serve      # serves dist/ on http://127.0.0.1:4174 with vercel.json's headers
```

## Deploy on Vercel

Import the repository in Vercel. `vercel.json` sets the framework (Vite), the build command and `dist/`,
so there is nothing to configure. For the custom domain, add `www.carapacesystems.com` to the project and point
a `CNAME` for `carapace` at `cname.vercel-dns.com`.

### Booking email

`/api/book` sends each request to `audit@carapacesystems.com` through [Brevo](https://www.brevo.com). Set these in the Vercel
project, under Environment Variables:

| Variable | What |
|---|---|
| `BREVO_API_KEY` | Required. Without it the form says it couldn't send and offers email instead |
| `BOOKING_FROM` | Optional. A bare address, `website@4aru5h.in` by default; the domain must be authenticated in Brevo |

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

The page quotes `public/self-check.json`, which comes from a scan of the live site. Refresh it after a deploy:

```sh
caliper scan https://www.carapacesystems.com --authorized-by "<your name>" --auth-ref "Own site" -o self.caliper.json
node scripts/self-check.mjs self.caliper.json <path to caliper>
```

## Layout

| Path | What |
|---|---|
| `index.html`, `book.html`, ... | One file per page. `<!-- include name -->` pulls in a partial |
| `partials/` | Header, footer, booking form and drawer, the sample explorer, head tags |
| `vite.config.ts` | Fills the partials, and builds the JSON-LD from the questions on the page |
| `api/book.ts` | The booking function |
| `src/styles.css` | Tokens, the grid, every section; reduced-motion rules at the end |
| `src/ui.ts` | The dock and the menu, the caliper's jaw, Canopy's vine |
| `src/sides.ts` | Blocks with two sides and a pair of buttons: they turn over once by themselves, then wait |
| `src/voice.ts` | The owner and developer voices, and the sweep between them. `/#technical` opens the developer's at the toolkit |
| `src/fake.ts` | The fake invoice that takes the visitor's business name; nothing typed there leaves the page |
| `src/booking.ts` | The booking sheet, the errors under each field, sending the form (then `/thanks`), the email fallback |
| `src/proof.ts` | The ledger check that runs in the browser |
| `src/shell.ts` | The shell in WebGL2: its plates and findings (and their plain-English names), the shaders and the swarm of bots |
| `src/world.ts` | Moves the one canvas to the scene on screen, and draws the shell and its labels there |
| `scripts/preview.mjs` | Packs the home page into one file in `preview/`, to try on a phone before deploying |
| `src/motion.ts` | Shared helpers: reduced motion, easing, the seeded random, the tick under the thumb |
| `brand/` | The mark: `carapace-mark.svg` (black and blue), `-reversed` (on black), `-mono`, and `-small` (the 4-line cut used for the favicon) |
| `scripts/canopy.mjs` | Draws the passage from Crucible to Canopy, drips into vines into leaves, and writes it into `index.html` |
| `scripts/mark.mjs` | Draws the mark and writes `brand/` and `public/favicon.svg` |
| `scripts/raster.mjs` | Renders the PNG icons, `favicon.ico` and `og.png` from the mark and the authorization PDF, with headless Chrome or Edge |
| `public/samples/` | A fictional audit's real output. Its numbers are quoted in `index.html`, `partials/proof.html`, `src/world.ts` and `src/shell.ts`, so change them together |
| `scripts/docs/` | The authorization template; `raster.mjs` prints it to `public/` |
| `public/` | Favicon, icons, share card (`og.png`), manifest, `security.txt`, `robots.txt`, `sitemap.xml` |
| `scripts/serve.mjs` | A local server that applies `vercel.json`'s headers |
