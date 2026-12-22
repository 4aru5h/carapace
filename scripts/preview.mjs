// Packs the home page into preview/ so it can be opened anywhere, such as a Claude artifact on a phone: styles,
// script and font inside the page, the sample ledger beside it, every other link pointing at the live site.
//   npm run build -- --base=./ --outDir=preview/.build && node scripts/preview.mjs
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../preview'), from = join(root, '.build'), LIVE = 'https://carapace.4aru5h.in';
let html = readFileSync(join(from, 'index.html'), 'utf8');
const pick = re => { const m = html.match(re); if (!m) throw new Error(`not found: ${re}`); return m; };
const read = path => readFileSync(join(from, path), 'utf8');

const js = pick(/<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>/), css = pick(/<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/);
const styles = read(css[1]).replace(/url\(["']?\.\/([^)"']+\.woff2)["']?\)/g, (_, f) => `url(data:font/woff2;base64,${readFileSync(join(from, 'assets', f)).toString('base64')})`);
// nothing here can receive a booking, so the form always says it didn't send
const script = read(js[1]).replaceAll('/api/book', 'blob:none').replace(/<\/script/g, '<\\/script');
html = html.replace(js[0], '').replace(css[0], '').replace(/<link rel="(?:preload|icon|apple-touch-icon|manifest|canonical)"[^>]*>\s*/g, '').replace(/<meta (?:property="og:|name="twitter:)[^>]*>\s*/g, '').replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/, '');
html = html.replace(/ download(?=>)/g, '').replace(/href="\/#/g, 'href="#').replace(/href="\.?\/(?=[a-z.])/g, `href="${LIVE}/`);
html = html.replace('</title>', () => `</title>\n<meta name="claude:search" content="A design preview of the Carapace website home page, a security audit and fix service. Built for phones first: a 3D shell you can touch, a blue scan line that scrolling drives down the page, a menu made from the logo's bars, sample reports, pricing and questions. White, black and electric blue.">\n<style>${styles}</style>`);
html = html.replace('</body>', () => `<script type="module">${script}</script>\n</body>`);
mkdirSync(join(root, 'samples'), { recursive: true });
writeFileSync(join(root, 'index.html'), html);
copyFileSync(join(from, 'samples/carapace-sample-ledger.json'), join(root, 'samples/carapace-sample-ledger.json'));
rmSync(from, { recursive: true, force: true });
console.log(`preview/index.html, ${(html.length / 1024).toFixed(0)} KB`);
