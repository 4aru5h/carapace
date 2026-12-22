// Draws the passage from Crucible to Canopy and writes it into index.html:  node scripts/canopy.mjs
// Crucible's molten blue drips off its edge, each drip is drawn out into a vine, and the vine turns green and puts out leaves.
// The growing itself is in src/styles.css (.grow) and starts in src/ui.ts, vine().
import { readFileSync, writeFileSync } from 'node:fs';
const W = 2400, H = 430, GAP = 100, N = W / GAP;
const LENGTHS = [330, 190, 270, 150, 300, 220], DRIPS = [92, 60, 78, 52, 86, 66];
const n = v => +v.toFixed(1);
const at = (stops, y) => {                       // the colour of the passage at a height
  let i = 0; while (i < stops.length - 2 && y > stops[i + 1][0]) i += 1;
  const [y0, a] = stops[i], [y1, b] = stops[i + 1], k = Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
  return '#' + a.map((c, j) => Math.round(c + (b[j] - c) * k).toString(16).padStart(2, '0')).join('');
};
const LEAF = [[60, [31, 59, 255]], [125, [24, 122, 170]], [200, [31, 154, 74]]], STEM = [[60, [31, 59, 255]], [140, [18, 96, 120]], [210, [12, 83, 41]]];
const xs = Array.from({ length: N }, (_, i) => GAP / 2 + i * GAP), len = i => LENGTHS[i % 6], drip = i => DRIPS[i % 6];
// the molten edge: it sags between the drips and runs down into each one
let melt = `M0 -2H${W}V22`;
for (let i = N - 1; i >= 0; i -= 1) {
  const x = xs[i], d = drip(i);
  melt += `C${x + 26} 24 ${x + 9} 34 ${x + 6.5} ${d - 8}C${x + 6} ${d + 3} ${x - 6} ${d + 3} ${x - 6.5} ${d - 8}C${x - 9} 34 ${x - 26} 24 ${x - GAP / 2} 22`;
}
melt += 'Z';
// how far down its own stem a leaf sits, in twelfths: .g0 to .g11 in the styles open it as the stem gets there
const step = (y, end) => Math.min(11, Math.max(0, Math.ceil((y - 8) / (end - 8) * 12) - 1));
const vines = xs.map((x, i) => {
  const top = drip(i) + 2, end = len(i), bend = (i % 2 ? -1 : 1) * 9;
  // straight down through the drip, then an easy bend
  const cx = y => { const k = Math.max(0, (y - top) / (end - top)); return x + bend * Math.min(1, k * 3) * Math.sin(k * Math.PI * 1.5); };
  let d = `M${x} 8L${x} ${top}`; for (let y = top + 12; y < end; y += 12) d += `L${n(cx(y))} ${n(y)}`; d += `L${n(cx(end))} ${end}`;
  let leaves = '', side = i % 2 ? 1 : -1;
  for (let y = drip(i) + 16; y < end - 14; y += 27) {
    const k = (y - top) / (end - top), size = n(0.34 + 0.2 * Math.sin(k * Math.PI));
    leaves += `<g transform="translate(${n(cx(y))} ${n(y)}) rotate(${side > 0 ? 32 : 148}) scale(${size} ${side > 0 ? size : -size})"><g class="bud g${step(y, end)}"><use href="#leaf" fill="${at(LEAF, y)}"/></g></g>`;
    side = -side;
  }
  leaves += `<g transform="translate(${n(cx(end))} ${end - 2}) rotate(90) scale(.52)"><g class="bud g11"><use href="#leaf" fill="${at(LEAF, end)}"/></g></g>`;
  return `<g class="hang"><path class="hang__stem" pathLength="1" d="${d}"/>${leaves}</g>`;
}).join('');
const stops = STEM.map(([y]) => `<stop offset="${n(y / H)}" stop-color="${at(STEM, y)}"/>`.replace(/offset="[^"]+"/, `offset="${(y / H).toFixed(3)}"`)).join('');
const svg = `<svg class="grow" data-grow viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><defs><linearGradient id="stem" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${H}">${stops}</linearGradient><g id="leaf"><path d="M0 0C22 -30 74 -40 120 -6C84 34 26 34 0 0Z"/><path class="grow__rib" d="M6 0Q56 -2 100 -5M34 -1L50 -15M36 -1L54 13M62 -2L78 -15M64 -2L82 10"/></g></defs>${vines}<path class="grow__melt" d="${melt}"/></svg>`;
const page = readFileSync('index.html', 'utf8'), old = /<svg class="(?:fringe|grow)".*?<\/svg>/s;
if (!old.test(page)) throw new Error('No passage in index.html to replace');
writeFileSync('index.html', page.replace(old, () => svg));
console.log(`index.html: ${N} vines, ${(svg.length / 1024).toFixed(1)} KB`);
