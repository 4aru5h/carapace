import { clamp, fitCanvas, lerp, reduced, whileVisible } from './motion';
import { buildShell, drawShell, type Shell } from './fx/shell';

/** The phone sheet. */
export function menu(): void {
  const btn = document.querySelector<HTMLButtonElement>('[data-menu]');
  const sheet = document.querySelector<HTMLElement>('[data-sheet]');
  const label = document.querySelector<HTMLElement>('[data-menu-label]');
  if (!btn || !sheet) return;
  let closing = 0;
  const open = () => {
    clearTimeout(closing);
    sheet.hidden = false;
    requestAnimationFrame(() => sheet.classList.add('is-in'));
    btn.setAttribute('aria-expanded', 'true');
    if (label) label.textContent = 'Close menu';
    document.documentElement.classList.add('is-locked');
  };
  const close = (focus = false) => {
    btn.setAttribute('aria-expanded', 'false');
    if (label) label.textContent = 'Open menu';
    document.documentElement.classList.remove('is-locked');
    sheet.classList.remove('is-in');
    closing = window.setTimeout(() => { sheet.hidden = true; }, reduced() ? 0 : 320);
    if (focus) btn.focus();
  };
  btn.addEventListener('click', () => (btn.getAttribute('aria-expanded') === 'true' ? close() : open()));
  sheet.addEventListener('click', e => { if ((e.target as Element).closest('a')) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) close(true); });
  matchMedia('(min-width: 960px)').addEventListener('change', e => { if (e.matches && !sheet.hidden) close(); });
}

/** The bar turns light over the night sections, and takes a ground once the hero is behind it. */
export function nav(): void {
  const bar = document.querySelector<HTMLElement>('[data-nav]');
  if (!bar) return;
  const nights = [...document.querySelectorAll<HTMLElement>('[data-theme="night"]')];
  let raf = 0;
  const update = () => {
    raf = 0;
    const y = bar.offsetHeight / 2;
    bar.classList.toggle('is-night', nights.some(el => { const r = el.getBoundingClientRect(); return r.top <= y && r.bottom > y; }));
    bar.classList.toggle('is-solid', scrollY > innerHeight * 0.6);
  };
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  update();
  // the current plate in the bar
  const links = [...bar.querySelectorAll<HTMLAnchorElement>('.nav__links a')];
  const map = new Map(links.map(a => [a.hash.slice(1), a]));
  const cur = new IntersectionObserver(entries => {
    entries.forEach(e => {
      const a = map.get(e.target.id);
      if (a && e.isIntersecting) { links.forEach(l => l.removeAttribute('aria-current')); a.setAttribute('aria-current', 'true'); }
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  map.forEach((_, id) => { const el = document.getElementById(id); if (el) cur.observe(el); });
}

/** Pl. IV: the rule nearest the middle of the screen finishes the sentence. */
export function terms(): void {
  const items = [...document.querySelectorAll<HTMLElement>('[data-term]')];
  if (!items.length) return;
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => e.target.classList.toggle('is-on', e.isIntersecting));
  }, { rootMargin: '-49% 0px -49% 0px' });
  items.forEach(el => io.observe(el));
}

/** Pl. V: the estimate prints once, the first time it comes on screen. */
export function receipt(): void {
  const slot = document.querySelector<HTMLElement>('[data-receipt]');
  if (!slot) return;
  if (reduced()) { slot.classList.add('is-printed'); return; }
  const io = new IntersectionObserver(([e]) => {
    if (e.isIntersecting) { slot.classList.add('is-printed'); io.disconnect(); }
  }, { threshold: 0.35 });
  io.observe(slot);
}

/** The close: the shell, sealed, catching the light from the pointer. */
export function night(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-night]');
  if (!canvas) return;
  let w = 0, h = 0, ox = 0, oy = 0;
  let shell: Shell = buildShell(100);
  const ctx = fitCanvas(canvas, (W, H) => {
    w = W; h = H;
    const wide = W >= 900;
    shell = buildShell(wide ? Math.min(H * 0.42, W * 0.3) : W * 0.55);
    ox = wide ? W * 0.84 : W * 0.8;
    oy = wide ? H * 0.46 : H * 0.3;
  });
  let target: [number, number] | null = null;
  const light: [number, number] = [-0.8, -0.6];
  const footer = canvas.parentElement ?? canvas;
  footer.addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect();
    target = [clamp((e.clientX - r.left - ox) / shell.a, -1.6, 1.6), clamp((e.clientY - r.top - oy) / shell.b, -1.6, 1.6)];
  });
  footer.addEventListener('pointerleave', () => { target = null; });
  const paint = (now: number) => {
    if (!w) return;
    const t = target ?? (reduced() ? [-0.8, -0.6] : [Math.cos(now / 3000) * 0.9, Math.sin(now / 3700) * 0.6 - 0.4]);
    light[0] = lerp(light[0], t[0], 0.06); light[1] = lerp(light[1], t[1], 0.06);
    ctx.clearRect(0, 0, w, h);
    drawShell(ctx, shell, ox, oy, { m: 1, f: 1, r: 1, now, light }, 'night', false);
  };
  whileVisible(canvas, paint);
}
