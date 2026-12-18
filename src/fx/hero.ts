import { C, MONO, finePointer, fitCanvas, lerp, reduced, rng, whileVisible } from '../motion';
import { buildShell, drawShell, plateAt, type Shell } from './shell';

/*
  Pl. I. The page is the surface a customer sees. A lens follows the pointer (and roams by itself on a
  phone, or goes where you touch) and shows what lies under it: the bot's view, a crawl log of a sample
  shop with its findings lit red, the shell they belong to, and the page's own headline as an outline.
  The lens's readout names the finding under it. The under layer is the same markup cloned, so it lines up
  with the surface at every width; it is inert and hidden from screen readers.
*/

const PLAIN = [
  'GET / 200', 'GET /robots.txt 200', 'HEAD / 200', 'server: nginx/1.14.0', 'x-powered-by: PHP/5.6.40', 'GET /wp-json/ 200',
  'GET /sitemap.xml 200', 'tls 1.2 ok', 'mx harborlane.example', 'spf ~all', 'GET /favicon.ico 200', 'GET /admin 302',
  'set-cookie: PHPSESSID', 'GET /contact 200', 'cert 61 days left', 'GET /login 200', 'GET /api/ 401', 'GET /cart 200',
  'aaaa none', 'GET /feed 200', 'cache-control: none', 'GET /wp-content/ 403', 'dkim selector1',
];
const HOT = [
  'GET /.env 200 text/plain', 'GET /.git/config 200', 'GET /backup.sql 200', 'tls 1.0 accepted', 'dmarc p=none',
  'jquery 1.12.4', 'hsts missing', 'plugin 4.2.1 known exploit',
];

export function startHero(hero: HTMLElement): { start: () => void } {
  const surface = hero.querySelector<HTMLElement>('[data-hero-surface]');
  const under = hero.querySelector<HTMLElement>('[data-hero-under]');
  const canvas = hero.querySelector<HTMLCanvasElement>('[data-xray]');
  const lens = hero.querySelector<HTMLElement>('[data-lens]');
  const read = hero.querySelector<HTMLElement>('[data-lens-read]');
  const ticks = hero.querySelector<SVGGElement>('[data-lens-ticks]');
  const hint = hero.querySelector<HTMLElement>('[data-hint]');
  if (!surface || !under || !canvas || !lens || !read) return { start: () => {} };

  // the surface again, as the x-ray outline
  const clone = surface.cloneNode(true) as HTMLElement;
  clone.classList.add('is-xray');
  clone.removeAttribute('data-hero-surface');
  clone.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
  clone.querySelectorAll('a').forEach(a => a.setAttribute('tabindex', '-1'));
  // one h1 on the page: the outline copy is a plain block that looks the same
  clone.querySelectorAll('h1').forEach(h => {
    const d = document.createElement('div');
    d.className = h.className;
    d.append(...h.childNodes);
    h.replaceWith(d);
  });
  under.append(clone);

  if (ticks) {
    const NS = 'http://www.w3.org/2000/svg';
    let d = '';
    for (let i = 0; i < 72; i += 1) {
      const a = (i / 72) * Math.PI * 2, l = i % 18 === 0 ? 12 : i % 6 === 0 ? 7 : 4;
      d += `M${(Math.cos(a) * 98).toFixed(2)} ${(Math.sin(a) * 98).toFixed(2)}L${(Math.cos(a) * (98 - l)).toFixed(2)} ${(Math.sin(a) * (98 - l)).toFixed(2)}`;
    }
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    ticks.append(p);
  }
  if (hint && !finePointer()) hint.textContent = 'Touch the page to move the lens. Underneath is what bots see.';

  let w = 0, h = 0, ox = 0, oy = 0, wide = false;
  let shell: Shell = buildShell(100);
  const log = document.createElement('canvas');
  const drawLog = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    log.width = Math.round(w * dpr); log.height = Math.round(h * dpr);
    const g = log.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.font = `400 11px ${MONO}`; g.textBaseline = 'top';
    const rand = rng(5);
    for (let y = 8; y < h; y += 17) {
      let x = 8 - rand() * 60;
      while (x < w) {
        const hot = rand() < 0.07;
        const t = hot ? HOT[(rand() * HOT.length) | 0] : PLAIN[(rand() * PLAIN.length) | 0];
        g.fillStyle = hot ? `rgba(${C.sigLit},0.75)` : `rgba(${C.paper},0.13)`;
        g.fillText(t, x, y);
        x += g.measureText(t).width + 22;
      }
    }
  };
  const ctx = fitCanvas(canvas, (W, H) => {
    w = W; h = H;
    wide = W >= 1000;
    const a = wide ? Math.min(H * 0.27, W * 0.15) : Math.min(W * 0.3, H * 0.17);
    shell = buildShell(a);
    ox = wide ? W * 0.72 : W * 0.5;
    oy = wide ? H * 0.5 : H * 0.42;
    drawLog();
  });

  // the lens
  const pos = { x: 0, y: 0, r: 0 };
  let target: { x: number; y: number } | null = null;
  let touchUntil = 0, running = false, lastRead = '';
  const R = () => (finePointer() ? Math.min(200, Math.max(130, w * 0.12)) : Math.min(120, w * 0.27));
  const roam = (now: number) => ({
    x: w * (0.5 + 0.32 * Math.sin(now / 2900)),
    y: h * (0.52 + 0.22 * Math.sin(now / 2100 + 1.3)),
  });
  hero.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const r = hero.getBoundingClientRect();
    target = { x: e.clientX - r.left, y: e.clientY - r.top };
  });
  hero.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') target = null; });
  hero.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    const r = hero.getBoundingClientRect();
    target = { x: e.clientX - r.left, y: e.clientY - r.top };
    touchUntil = performance.now() + 3500;
  });

  const frame = (now: number) => {
    if (!w) return;
    // where the lens wants to be
    let t = target;
    if (!t || (!finePointer() && now > touchUntil)) { t = reduced() ? { x: ox, y: oy } : roam(now); if (!finePointer()) target = null; }
    const k = reduced() ? 1 : 0.14;
    pos.x = lerp(pos.x, t.x, k); pos.y = lerp(pos.y, t.y, k);
    if (running) pos.r = lerp(pos.r, R(), reduced() ? 1 : 0.07);
    under.style.setProperty('--x', `${pos.x.toFixed(1)}px`);
    under.style.setProperty('--y', `${pos.y.toFixed(1)}px`);
    under.style.setProperty('--r', `${pos.r.toFixed(1)}px`);
    lens.style.setProperty('--r', `${pos.r.toFixed(1)}px`);
    lens.style.transform = `translate(${(pos.x - pos.r).toFixed(1)}px, ${(pos.y - pos.r).toFixed(1)}px)`;

    // the bot's view
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(log, 0, 0, w, h);
    drawShell(ctx, shell, ox, oy, { m: 1, f: 0, r: 0, now, light: [0, 0] }, 'xray', wide && ox + shell.a + 230 < w);
    const scan = ((now / 5200) % 1) * (h + 200) - 100;
    const g = ctx.createLinearGradient(0, scan - 80, 0, scan);
    g.addColorStop(0, `rgba(${C.sigLit},0)`); g.addColorStop(1, `rgba(${C.sigLit},0.08)`);
    ctx.fillStyle = g; ctx.fillRect(0, scan - 80, w, 80);

    // the readout names what is under the lens
    const p = plateAt(shell, pos.x - ox, pos.y - oy);
    const text = p?.f
      ? `${p.f.label || 'finding'} · ${p.f.score.toFixed(1)}${p.f.critical ? ' critical' : ''}`
      : p ? 'plate · nothing found' : `x ${String(Math.round(pos.x)).padStart(4, '0')} · y ${String(Math.round(pos.y)).padStart(4, '0')}`;
    if (text !== lastRead) { read.textContent = text; read.classList.toggle('is-hot', !!p?.f); lastRead = text; }
  };

  const loop = whileVisible(hero, frame, '0px');
  return {
    start: () => {
      running = true;
      const r0 = roam(performance.now());
      pos.x = r0.x; pos.y = r0.y;
      hero.classList.add('is-live');
      loop.wake();
    },
  };
}
