// Draws the Carapace mark: a shell built from scan lines, the line being checked in blue.
// Writes the brand SVGs and the favicon, and prints the bars for the inline copies in index.html.
//   node scripts/mark.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

const INK = '#0a0a0a', PAPER = '#f3f3f1', BLUE = '#1f3bff', BLUE_LIT = '#7083ff';
const f = n => +n.toFixed(2);

/** Bars filling a slightly full ellipse (superellipse, n = 2.2) of half-size a x b, centred in a size x size box. */
function bars({ size, a, b, rows, h, sig }) {
  const c = size / 2, step = (2 * b - h) / (rows - 1);
  return Array.from({ length: rows }, (_, i) => {
    const y = c - b + h / 2 + i * step;
    const t = Math.abs(y - c) / b;
    const w = 2 * a * Math.pow(1 - Math.pow(t, 2.2), 1 / 2.2);
    return { x: f(c - w / 2), y: f(y - h / 2), w: f(w), h, r: h / 2, sig: i === sig };
  });
}
const rects = (list, ink, blue, cls = false) => list.map(r =>
  `<rect${cls && r.sig ? ' class="sig"' : ''} x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="${r.r}" fill="${r.sig ? blue : ink}"/>`).join('');

const MAIN = bars({ size: 48, a: 18.5, b: 21.5, rows: 7, h: 4.6, sig: 2 });
const SMALL = bars({ size: 32, a: 13.6, b: 14, rows: 4, h: 5, sig: 1 });
const svg = (vb, body, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb} ${vb}">${extra}${body}</svg>\n`;

mkdirSync('brand', { recursive: true });
writeFileSync('brand/carapace-mark.svg', svg(48, rects(MAIN, INK, BLUE)));
writeFileSync('brand/carapace-mark-reversed.svg', svg(48, rects(MAIN, PAPER, BLUE_LIT)));
writeFileSync('brand/carapace-mark-mono.svg', svg(48, rects(MAIN, INK, INK)));
writeFileSync('brand/carapace-mark-small.svg', svg(32, rects(SMALL, INK, BLUE)));
// the favicon follows the browser's light or dark theme
const style = `<style>.k{fill:${INK}}.s{fill:${BLUE}}@media (prefers-color-scheme:dark){.k{fill:${PAPER}}.s{fill:${BLUE_LIT}}}</style>`;
writeFileSync('public/favicon.svg', svg(32, SMALL.map(r => `<rect class="${r.sig ? 's' : 'k'}" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="${r.r}"/>`).join(''), style));
console.log(MAIN.map(r => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="${r.r}"/>`).join(''));
