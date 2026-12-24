// Renders the PNG icons, the share card and the authorization template with headless Chrome (or Edge).
//   node scripts/raster.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const BROWSERS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
];
const browser = BROWSERS.find(existsSync);
if (!browser) throw new Error('No Chrome or Edge found');

const mark = readFileSync('brand/carapace-mark.svg', 'utf8');
const font = pathToFileURL(resolve('node_modules/@fontsource-variable/host-grotesk/files/host-grotesk-latin-wght-normal.woff2')).href;
const dir = mkdtempSync(join(tmpdir(), 'carapace-raster-'));
const head = `<meta charset="utf-8"><style>@font-face{font-family:H;src:url(${font}) format("woff2");font-weight:300 800}
*{margin:0;box-sizing:border-box}html,body{width:100%;height:100%;background:#fff;color:#0a0a0a;font-family:H,Helvetica,Arial,sans-serif;overflow:hidden}</style>`;

function shoot(name, w, h, body, to = resolve('public', name)) {
  const file = join(dir, `${name}.html`);
  writeFileSync(file, `<!doctype html><html><head>${head}</head><body>${body}</body></html>`);
  execFileSync(browser, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    `--window-size=${w},${h}`, `--screenshot=${to}`, '--virtual-time-budget=2000', pathToFileURL(file).href], { stdio: 'ignore' });
  console.log(`${to}  ${w}x${h}`);
}

// a fixed box at the top left: headless Chrome keeps a minimum window width, and the screenshot is cropped from it
const icon = (box, s) => `<div style="position:absolute;left:0;top:0;width:${box}px;height:${box}px;display:grid;place-items:center"><div style="width:${s}px;height:${s}px">${mark.replace('<svg ', '<svg width="100%" height="100%" ')}</div></div>`;
shoot('icon-512.png', 512, 512, icon(512, 300));
shoot('icon-192.png', 192, 192, icon(192, 112));
shoot('apple-touch-icon.png', 180, 180, icon(180, 104));

// favicon.ico, for whatever asks for that address without reading the page: PNGs behind an ICO directory
const small = readFileSync('brand/carapace-mark-small.svg', 'utf8').replace('<svg ', '<svg width="100%" height="100%" ');
const sizes = [16, 32, 48].map(s => {
  const to = join(dir, `ico-${s}.png`);
  shoot(`ico-${s}.png`, s, s, `<div style="position:absolute;left:0;top:0;width:${s}px;height:${s}px">${small}</div>`, to);
  return { s, png: readFileSync(to) };
});
const top = Buffer.alloc(6 + 16 * sizes.length);
top.writeUInt16LE(1, 2); top.writeUInt16LE(sizes.length, 4);
let at = top.length;
sizes.forEach(({ s, png }, i) => {
  const o = 6 + 16 * i;
  top[o] = s; top[o + 1] = s;
  top.writeUInt16LE(1, o + 4); top.writeUInt16LE(32, o + 6); top.writeUInt32LE(png.length, o + 8); top.writeUInt32LE(at, o + 12);
  at += png.length;
});
writeFileSync('public/favicon.ico', Buffer.concat([top, ...sizes.map(x => x.png)]));

const blue = '#1f3bff';
shoot('og.png', 1200, 630, `
<div style="position:absolute;inset:0;border:1px solid #0a0a0a"></div>
<div style="position:absolute;inset:48px 64px 40px;display:flex;flex-direction:column;justify-content:space-between">
  <div style="display:flex;justify-content:space-between;align-items:center;padding-top:16px;border-top:3px solid #0a0a0a;font-size:22px;font-weight:500">
    <span style="display:flex;align-items:center;gap:14px;font-size:30px;font-weight:650;letter-spacing:-0.045em"><span style="width:34px;height:34px;display:block">${mark.replace('<svg ', '<svg width="100%" height="100%" ')}</span>Carapace</span>
    <span>Security checks and fixes for businesses</span>
  </div>
  <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:40px">
    <p style="font-size:132px;line-height:0.86;font-weight:650;letter-spacing:-0.06em">Bots already<br>audited <span style="color:${blue}">you.</span></p>
    <div style="width:230px;height:230px;flex:none;margin-bottom:6px">${mark.replace('<svg ', '<svg width="100%" height="100%" ')}</div>
  </div>
  <div style="display:flex;justify-content:space-between;font-size:26px;font-weight:600;letter-spacing:-0.02em"><span>Finds the gaps scammers use, then fixes them. First check free.</span><span>www.carapacesystems.com</span></div>
</div>`);

const doc = join(dir, 'authorization.html');
writeFileSync(doc, readFileSync('scripts/docs/authorization.html', 'utf8').replace('<style>', `<style>@font-face{font-family:H;src:url(${font}) format("woff2");font-weight:300 800}`));
execFileSync(browser, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${resolve('public/carapace-authorization-template.pdf')}`, pathToFileURL(doc).href], { stdio: 'ignore' });
console.log('public/carapace-authorization-template.pdf');
