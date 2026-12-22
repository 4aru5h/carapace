/** Shared motion helpers: every effect asks here before it moves. */
const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
export const reduced = (): boolean => reducedQuery.matches;

export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** A small seeded random generator, so every load builds the same shell. */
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

/** A light tick under the thumb, where the phone allows it. */
export function tick(ms = 6): void {
  try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); } catch { /* not allowed here */ }
}
