import { clamp, reduced, tick } from './motion';

const q = <T extends Element>(s: string, root: ParentNode = document) => root.querySelector<T>(s);
const all = <T extends Element>(s: string, root: ParentNode = document) => [...root.querySelectorAll<T>(s)];

/** The dock and the menu. The menu is the mark: its seven bars fly out of the dock and become the seven places. */
export function dock(): void {
  const btn = q<HTMLButtonElement>('[data-menu]'), panel = q<HTMLElement>('[data-menu-panel]');
  const label = q('[data-menu-label]'), where = q('[data-where]');
  if (!btn || !panel) return;
  const links = all<HTMLAnchorElement>('a', panel), bars = all<SVGRectElement>('.mark rect', btn);
  const sections = all<HTMLElement>('[data-chapter]');
  let open = false, here = -1;

  const spy = () => {
    let n = -1;
    const at = innerHeight * 0.45;
    for (const s of sections) if (s.getBoundingClientRect().top <= at) n = Number(s.dataset.chapter);
    if (n === here) return;
    here = n;
    bars.forEach((b, i) => b.classList.toggle('is-here', i === n));
    links.forEach((a, i) => (i === n ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    if (where && !open) where.textContent = n < 0 ? 'Menu' : links[n].dataset.place ?? '';
  };
  if (sections.length) {
    let raf = 0;
    addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; spy(); }); }, { passive: true });
    spy();
  }

  const fly = (out: boolean) => {
    const from = bars.map(b => b.getBoundingClientRect()), to = links.map(a => a.getBoundingClientRect());
    return Promise.all(links.map((a, i) => {
      const f = from[i], t = to[i];
      const small = { transform: `translate(${f.left - t.left}px,${f.top - t.top}px) scale(${f.width / t.width},${f.height / t.height})`, color: 'transparent', transformOrigin: '0 0' };
      const big = { transform: 'none', transformOrigin: '0 0' };
      return a.animate(out ? [small, big] : [big, small], { duration: reduced() ? 0 : out ? 460 : 260, delay: reduced() ? 0 : (out ? 6 - i : i) * (out ? 22 : 10), easing: out ? 'cubic-bezier(0.2,1.15,0.35,1)' : 'cubic-bezier(0.5,0,0.8,0.3)', fill: 'both' }).finished.catch(() => undefined);
    }));
  };
  const settle = () => links.forEach(a => a.getAnimations().forEach(x => x.cancel()));
  const show = () => {
    if (open) return;
    open = true;
    panel.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    if (label) label.textContent = 'Close menu';
    if (where) where.textContent = 'Close';
    document.documentElement.classList.add('is-locked');
    settle(); tick(12);
    void fly(true);
  };
  const hide = async (focus = false) => {
    if (!open) return;
    open = false;
    btn.setAttribute('aria-expanded', 'false');
    if (label) label.textContent = 'Open menu';
    if (where) where.textContent = here < 0 ? 'Menu' : links[here].dataset.place ?? '';
    document.documentElement.classList.remove('is-locked');
    panel.classList.remove('is-scrub');
    if (focus) btn.focus();
    settle();
    await fly(false);
    if (!open) { panel.hidden = true; settle(); }
  };
  // on the same page: jump under the cover of the menu, then fold it away
  const go = (a: HTMLAnchorElement) => {
    const target = a.pathname === location.pathname ? document.getElementById(a.hash.slice(1)) : null;
    if (!target) { location.href = a.href; return; }
    document.documentElement.classList.remove('is-locked');
    scrollTo({ top: a.hash === '#top' ? 0 : target.getBoundingClientRect().top + scrollY, behavior: 'instant' });
    try { history.replaceState(null, '', a.hash); } catch { /* a framed page may not */ }
    target.tabIndex = -1; target.focus({ preventScroll: true }); target.style.outline = 'none';
    spy(); void hide();
  };
  links.forEach(a => a.addEventListener('click', e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); go(a); }));

  // press the mark and slide: one movement opens the menu, picks a bar and goes there
  let start: { x: number; y: number } | null = null, scrub = false, over: HTMLAnchorElement | null = null, eat = false;
  const pick = (x: number, y: number) => {
    const side = innerHeight <= 520; // on its side, the bars stand in two columns
    const a = links.find(l => { const r = l.getBoundingClientRect(); return y >= r.top - 4 && y <= r.bottom + 4 && (!side || (x >= r.left - 6 && x <= r.right + 6)); }) ?? null;
    if (a === over) return;
    over?.classList.remove('is-over'); a?.classList.add('is-over'); over = a;
    if (a) tick(8);
  };
  btn.addEventListener('pointerdown', e => { if (e.button) return; start = { x: e.clientX, y: e.clientY }; eat = false; btn.setPointerCapture(e.pointerId); });
  btn.addEventListener('pointermove', e => {
    if (!start) return;
    if (!scrub && !open && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12) { scrub = true; show(); panel.classList.add('is-scrub'); }
    if (scrub) pick(e.clientX, e.clientY);
  });
  const end = (e: PointerEvent) => {
    if (scrub) {
      eat = true; setTimeout(() => { eat = false; }, 50);
      const a = over; over?.classList.remove('is-over'); over = null;
      panel.classList.remove('is-scrub');
      if (a && e.type === 'pointerup') go(a);
    }
    start = null; scrub = false;
  };
  btn.addEventListener('pointerup', end); btn.addEventListener('pointercancel', end);
  btn.addEventListener('click', () => { if (eat) return; if (open) void hide(); else show(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && open) void hide(true); });
  document.addEventListener('click', e => { if (open && (e.target as Element).closest('[data-book]')) void hide(); }, true);
}

/** The caliper: the jaw rides at the thumb, and the check it is measuring stands out. */
export function caliper(): void {
  const root = q<HTMLElement>('[data-caliper]'), read = root && q('[data-reading]', root);
  if (!root || !read) return;
  const items = all<HTMLElement>('.checks li', root);
  let raf = 0, near = false;
  const update = () => {
    raf = 0;
    const y = innerHeight * 0.46 + 26, first = items[0].getBoundingClientRect(), last = items[items.length - 1].getBoundingClientRect();
    read.textContent = (9.1 * clamp((y - first.top) / (last.bottom - first.top))).toFixed(1);
    items.forEach(li => { const r = li.getBoundingClientRect(); li.classList.toggle('is-on', r.top - 28 <= y && r.bottom + 28 > y); });
  };
  new IntersectionObserver(([e]) => { near = e.isIntersecting; update(); }).observe(root);
  addEventListener('scroll', () => { if (near && !raf) raf = requestAnimationFrame(update); }, { passive: true });
  update();
}

/** Same input, same answer. The left column lands differently every run; the right one hashes the same. */
export function versus(): void {
  const root = q<HTMLElement>('[data-versus]'), bar = root && q<HTMLElement>('[data-rerun]', root), out = root && q('[data-run-out]', root);
  if (!root || !bar || !out) return;
  const left = all<HTMLElement>('tbody td:nth-child(2)', root), right = all<HTMLElement>('tbody td:nth-child(3)', root);
  bar.hidden = false;
  const words = left.flatMap(td => {
    const spans = (td.textContent ?? '').split(' ').map(t => { const s = document.createElement('span'); s.className = 'w'; s.textContent = t; return s; });
    td.replaceChildren(...spans.flatMap((s, i) => (i ? [' ', s] : [s])));
    return spans;
  });
  let runs = 0;
  q('[data-run]', root)?.addEventListener('click', async () => {
    runs += 1; tick(10);
    if (!reduced()) words.forEach(w => { w.style.transform = `translate(${(Math.random() * 14 - 7).toFixed(1)}px,${(Math.random() * 12 - 6).toFixed(1)}px) rotate(${(Math.random() * 22 - 11).toFixed(1)}deg)`; });
    let hash = '';
    try {
      const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(right.map(t => t.textContent).join('\n')));
      hash = [...new Uint8Array(b)].slice(0, 4).map(v => v.toString(16).padStart(2, '0')).join('');
    } catch { /* no hashing on this connection */ }
    out.textContent = `Run ${runs}. The left side moved again. The right side is unchanged${hash ? `, SHA-256 ${hash}…` : ''}. An illustration, computed in your browser.`;
  });
}

/** The estimate comes out of the slot as you scroll. Swiping the stub tears it off and opens the booking. */
export function printer(): void {
  const root = q<HTMLElement>('[data-printer]'), paper = root && q<HTMLElement>('[data-receipt]', root), stub = root && q<HTMLElement>('[data-stub]', root);
  if (!root || !paper || !stub) return;
  if (!reduced()) {
    let raf = 0, near = false, shown = 0;
    const update = () => {
      raf = 0;
      const r = root.getBoundingClientRect(), p = clamp((innerHeight * 0.94 - r.top) / (innerHeight * 0.66));
      // it only ever comes out, line by line
      shown = Math.max(shown, p >= 1 ? 1 : Math.floor(p * 26) / 26);
      paper.style.transform = shown >= 1 ? '' : `translateY(${((shown - 1) * 100).toFixed(2)}%)`;
    };
    new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) update(); }).observe(root);
    addEventListener('scroll', () => { if (near && !raf) raf = requestAnimationFrame(update); }, { passive: true });
    update();
  }
  let x0: number | null = null, dx = 0, moved = false;
  stub.addEventListener('pointerdown', e => { if (e.button) return; x0 = e.clientX; dx = 0; moved = false; stub.classList.remove('is-loose'); });
  stub.addEventListener('pointermove', e => {
    if (x0 === null) return;
    dx = e.clientX - x0;
    if (Math.abs(dx) > 8 && !moved) { moved = true; stub.setPointerCapture(e.pointerId); }
    if (moved) { stub.style.transformOrigin = dx > 0 ? '100% 0' : '0 0'; stub.style.transform = `rotate(${(-dx / stub.offsetWidth * 13).toFixed(2)}deg) translateY(${Math.abs(dx) * 0.06}px)`; }
  });
  const end = (e: PointerEvent) => {
    if (x0 === null) return;
    x0 = null;
    if (!moved) return;
    if (e.type === 'pointerup' && Math.abs(dx) > stub.offsetWidth * 0.32) {
      stub.classList.add('is-torn'); tick(24);
      stub.style.transform = `translate(${dx * 0.7}px,130vh) rotate(${dx > 0 ? 38 : -38}deg)`;
      setTimeout(() => { moved = false; stub.click(); }, 320);
      setTimeout(() => { stub.classList.remove('is-torn'); stub.style.transform = ''; }, 1300);
    } else { stub.classList.add('is-loose'); stub.style.transform = ''; }
  };
  stub.addEventListener('pointerup', end); stub.addEventListener('pointercancel', end);
  stub.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
}
