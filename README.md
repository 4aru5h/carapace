# Carapace

The website for **Carapace**: security audits and fixes for businesses, built on two engines:
**Caliper** (measure; [source-available](https://github.com/4aru5h/caliper)) and **Crucible** (fix; in-house).

A static site: Vite and plain TypeScript, no framework, one self-hosted family (Host Grotesk) plus the
system monospace for real terminal output. Set like a Swiss engineering report: white, black and one electric
blue that marks what is exposed. The page opens by checking its own shell (real requests from the visitor's
browser to this site's `/.env`, `/.git/config` and friends, plus a read of its own security headers), then the
two halves part. A lens shows the bot's view under the hero; a pinned scroll scene measures, seals and
rechecks a sample shop's shell. Everything is HTML and CSS underneath, so the page reads in full with scripts off.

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

`vercel.json` also sends the security headers: a strict Content-Security-Policy (`script-src 'self'`,
`style-src 'self'`, no inline code anywhere), HSTS, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy,
Permissions-Policy, COOP and CORP, and a year-long immutable cache for hashed assets.

## Checking it

`npm run serve`, then audit it with Caliper (it is our own site, so the authorization is ours):

```sh
caliper scan http://127.0.0.1:4174 --authorized-by "<your name>" --auth-ref "Own site"
```

The only finding locally is plain HTTP, which Vercel replaces with HTTPS and HSTS.

## Layout

| Path | What |
|---|---|
| `index.html` | The whole page, with every word in the markup |
| `src/styles.css` | Tokens, the grid, every section; reduced-motion rules at the end |
| `src/ui.ts` | Phone menu, the bar's colour, the rules' highlight, the estimate printing, the closing shell |
| `src/fx/intro.ts` | The opening: the live self-check, then the shell opens (once a session, skippable) |
| `src/fx/hero.ts` | The lens and the bot's view under it |
| `src/fx/shell.ts` | The carapace: geometry, findings and the three ways it is drawn |
| `src/fx/specimen.ts` | The pinned process: measured, sealed, proven, driven by scroll |
| `src/motion.ts` | Shared helpers: reduced motion, visible-only animation, canvas sizing, colours |
| `brand/` | The mark: `carapace-mark.svg` (black and blue), `-reversed` (on black), `-mono`, and `-small` (the 4-line cut used for the favicon) |
| `scripts/mark.mjs` | Draws the mark and writes `brand/` and `public/favicon.svg` |
| `scripts/raster.mjs` | Renders the PNG icons and `og.png` from the mark with headless Chrome or Edge |
| `public/` | Favicon, icons, share card (`og.png`), manifest |
| `scripts/serve.mjs` | A local server that applies `vercel.json`'s headers |
