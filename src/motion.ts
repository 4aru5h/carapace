/** Shared motion settings: every effect asks here before it moves. */
const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
const fineQuery = matchMedia('(hover: hover) and (pointer: fine)');

export const reduced = (): boolean => reducedQuery.matches;
export const finePointer = (): boolean => fineQuery.matches;

export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/** Runs `frame` on every animation frame while `el` is on screen and the tab is visible. */
export function whileVisible(el: Element, frame: (t: number) => void, margin = '80px'): { wake: () => void } {
  let visible = false;
  let raf = 0;
  const loop = (t: number) => {
    frame(t);
    raf = visible && !document.hidden ? requestAnimationFrame(loop) : 0;
  };
  const wake = () => {
    if (!raf && visible && !document.hidden) raf = requestAnimationFrame(loop);
  };
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    wake();
  }, { rootMargin: margin }).observe(el);
  document.addEventListener('visibilitychange', wake);
  return { wake };
}

/** A canvas sized to its box in CSS pixels, drawn at the device's pixel ratio (at most 2). */
export function fitCanvas(canvas: HTMLCanvasElement, onResize: (w: number, h: number) => void): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) throw new Error('2d canvas unavailable');
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    onResize(w, h);
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  return ctx;
}

/** A small seeded random generator, so every load draws the same shell. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** RGB triplets, for rgba() with a changing alpha. sig marks what is exposed, done what is proven. */
export const C = {
  paper: '243,243,241',
  ink: '10,10,10',
  sig: '31,59,255',
  sigLit: '112,131,255',
  done: '10,10,10',
  doneLit: '255,255,255',
};
export const MONO = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';
export const SANS = '"Host Grotesk Variable", "Helvetica Neue", Helvetica, Arial, sans-serif';
