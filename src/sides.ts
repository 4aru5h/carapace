import { reduced, tick } from './motion';

/*
  Two-sided blocks: one thing shown two ways, with a pair of buttons to choose. The first time a block comes into view
  it turns over by itself, once, so nobody has to find the buttons to get the point. After that it is the reader's.
  Without scripts both sides are simply on the page.
*/
export function sides(): void {
  document.querySelectorAll<HTMLElement>('[data-sides]').forEach(root => {
    const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-side]')], group = root.querySelector<HTMLElement>('[data-side-group]');
    const panes = [...root.querySelectorAll<HTMLElement>('[data-pane]')];
    if (buttons.length !== 2 || !group) return;
    let timer = 0, played = false;
    const set = (after: boolean) => {
      root.classList.toggle('is-after', after);
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String((i === 1) === after)));
      panes.forEach(p => { p.inert = (p.dataset.pane === 'after') !== after; });
      count(root, after);
      document.dispatchEvent(new Event('carapace:sides'));
    };
    group.hidden = false;
    set(false);
    buttons.forEach((b, i) => b.addEventListener('click', () => { played = true; clearTimeout(timer); tick(12); set(i === 1); }));
    new IntersectionObserver(([e], self) => {
      clearTimeout(timer);
      if (played) { self.disconnect(); return; }
      if (e.isIntersecting) timer = window.setTimeout(() => { played = true; self.disconnect(); set(true); }, 2200);
    }, { rootMargin: '-45% 0px -45% 0px' }).observe(root);
  });
}

/** The sample shop's score runs up as its gaps close. */
const running = new WeakMap<HTMLElement, number>();
function count(root: HTMLElement, after: boolean): void {
  const n = root.querySelector<HTMLElement>('[data-score]');
  if (!n) return;
  cancelAnimationFrame(running.get(n) ?? 0);
  const from = Number(n.textContent), to = Number(after ? n.dataset.after : n.dataset.before), t0 = performance.now(), ms = reduced() ? 0 : 1400;
  const step = (now: number) => {
    const t = ms ? Math.min(1, Math.max(0, (now - t0) / ms)) : 1;
    n.textContent = String(Math.round(from + (to - from) * t));
    if (t < 1) running.set(n, requestAnimationFrame(step));
  };
  step(t0);
}
