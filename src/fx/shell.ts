import { C, SANS, clamp, rng, smooth, lerp, easeOut } from '../motion';

/*
  The carapace: a turtle's shell seen from above, drawn like a specimen plate. A ring of marginal scutes
  around a field of hexagonal ones. Each scute is a part of a sample business (harborlane.example); 24 of
  them are findings. The same geometry is drawn three ways:
    stage  on paper, driven by scroll: measured (findings go red), sealed (lacquer spreads from the spine),
           proven (a recheck passes top to bottom and ticks each finding).
    xray   on black, under the hero's lens: the bot's view, every finding lit.
    night  on black, in the footer: the whole shell sealed, catching the light.
  Lacquered scutes are flat-shaded facets of a dome, with a hard highlight where the light glances off.
*/

export interface Finding { score: number; label: string; critical?: boolean; handoff?: boolean; sealed?: string; proof?: string; side?: -1 | 1 }
export interface Plate {
  pts: [number, number][]; cx: number; cy: number; marginal: boolean; f: Finding | null;
  seal: number; down: number; n: [number, number, number]; r: number;
}
export interface Shell { a: number; b: number; ri: number; s: number; plates: Plate[] }
export interface Frame { m: number; f: number; r: number; now: number; light: [number, number] }

const CRITICAL: (Finding & { at: [number, number] })[] = [
  { score: 9.1, label: '/.env served as text', critical: true, sealed: 'blocked at the edge', proof: '403 · was 9.1', side: -1, at: [-0.46, -0.42] },
  { score: 9.1, label: 'wp-config.php.bak public', critical: true, sealed: 'blocked at the edge', proof: '403 · was 9.1', side: -1, at: [-0.42, 0.3] },
  { score: 9.1, label: 'server login public', critical: true, sealed: 'blocked at the edge', proof: '403 · was 9.1', side: 1, at: [0.46, -0.18] },
  { score: 9.8, label: 'File Manager 6.8, KEV', critical: true, sealed: 'updated to 6.9', proof: '6.9 · was 9.8', side: 1, at: [0.38, 0.5] },
];
const OTHERS: Finding[] = [
  { score: 4.8, label: 'TLS 1.0' }, { score: 3.1, label: 'cookie without SameSite', handoff: true }, { score: 4.2, label: 'HSTS' },
  { score: 3.3, label: 'login page cached', handoff: true }, { score: 4.3, label: 'framing' }, { score: 3.1, label: 'unused subdomain', handoff: true },
  { score: 7.5, label: '/.git/config public' }, { score: 7.5, label: 'backup.sql public' }, { score: 7.5, label: 'Duplicator 1.3.26, KEV' },
  { score: 5.3, label: 'login names listed' }, { score: 5.4, label: 'no CSP' }, { score: 4.3, label: 'DMARC p=none' },
  { score: 3.1, label: 'SPF ?all' }, { score: 3.1, label: 'nosniff' },
];

export function buildShell(a: number): Shell {
  const b = a * 1.2;
  const ri = 0.8;
  const plates: Plate[] = [];
  const normal = (x: number, y: number, k: number): [number, number, number] => {
    const nx = (x / a) * k, ny = (y / b) * k;
    const nz = Math.sqrt(Math.max(0.08, 1 - (nx * nx + ny * ny)));
    const l = Math.hypot(nx, ny, nz);
    return [nx / l, ny / l, nz / l];
  };
  // the marginal ring
  const N = 26;
  for (let i = 0; i < N; i += 1) {
    const t0 = (i / N) * Math.PI * 2 - Math.PI / 2, t1 = ((i + 1) / N) * Math.PI * 2 - Math.PI / 2;
    const pts: [number, number][] = [];
    for (let k = 0; k <= 4; k += 1) { const t = lerp(t0, t1, k / 4); pts.push([a * Math.cos(t), b * Math.sin(t)]); }
    for (let k = 4; k >= 0; k -= 1) { const t = lerp(t0, t1, k / 4); pts.push([ri * a * Math.cos(t), ri * b * Math.sin(t)]); }
    const tm = (t0 + t1) / 2;
    const cx = 0.9 * a * Math.cos(tm), cy = 0.9 * b * Math.sin(tm);
    plates.push({ pts, cx, cy, marginal: true, f: null, seal: 0, down: 0, n: normal(cx, cy, 1.15), r: 0.9 });
  }
  // the hexagonal field, clipped to the inner ellipse when drawn
  const s = a * 0.158;
  const hw = Math.sqrt(3) * s, rh = 1.5 * s;
  const rows = Math.ceil((ri * b + s) / rh);
  for (let r = -rows; r <= rows; r += 1) {
    const y = r * rh;
    const off = Math.abs(r) % 2 ? hw / 2 : 0;
    const cols = Math.ceil((ri * a + s) / hw) + 1;
    for (let c = -cols; c <= cols; c += 1) {
      const x = c * hw + off;
      const e = (x / (ri * a + s * 1.05)) ** 2 + (y / (ri * b + s * 1.05)) ** 2;
      if (e > 1) continue;
      const pts: [number, number][] = [];
      for (let k = 0; k < 6; k += 1) { const ang = (Math.PI / 3) * k - Math.PI / 2; pts.push([x + Math.cos(ang) * s * 0.99, y + Math.sin(ang) * s * 0.99]); }
      plates.push({ pts, cx: x, cy: y, marginal: false, f: null, seal: 0, down: 0, n: normal(x, y, 0.95), r: Math.sqrt((x / (ri * a)) ** 2 + (y / (ri * b)) ** 2) });
    }
  }
  // findings: the four critical ones where the callouts can reach them, the rest scattered
  const taken = new Set<Plate>();
  const core = plates.filter(p => !p.marginal && p.r < 0.82);
  for (const c of CRITICAL) {
    const tx = c.at[0] * a, ty = c.at[1] * b;
    let best = core[0], bd = Infinity;
    for (const p of core) { const d = Math.hypot(p.cx - tx, p.cy - ty); if (!taken.has(p) && d < bd) { bd = d; best = p; } }
    best.f = c; taken.add(best);
  }
  const rand = rng(11);
  const pool = plates.filter(p => !taken.has(p) && (p.marginal || p.r < 0.86));
  for (let i = 0; i < 20 && pool.length; i += 1) {
    const p = pool.splice(Math.floor(rand() * pool.length), 1)[0];
    p.f = OTHERS[i] ?? { score: 0, label: 'informational' };
    taken.add(p);
  }
  // sealing order: out from the spine; the recheck runs top to bottom
  const bySeal = [...plates].sort((p, q) => (Math.abs(p.cx) / a + (p.marginal ? 0.25 : 0) + Math.abs(p.cy) / b * 0.15) - (Math.abs(q.cx) / a + (q.marginal ? 0.25 : 0) + Math.abs(q.cy) / b * 0.15));
  bySeal.forEach((p, i) => { p.seal = i / (bySeal.length - 1); });
  plates.forEach(p => { p.down = (p.cy + b) / (2 * b); });
  return { a, b, ri, s, plates };
}

/** The plate under a point given relative to the shell's centre, if any. */
export function plateAt(shell: Shell, x: number, y: number): Plate | null {
  if ((x / shell.a) ** 2 + (y / shell.b) ** 2 > 1) return null;
  let best: Plate | null = null, bd = Infinity;
  for (const p of shell.plates) { const d = Math.hypot(p.cx - x, p.cy - y); if (d < bd) { bd = d; best = p; } }
  return best;
}

/** A lacquered scute's grey under a light from (lx, ly): flat-shaded facets of a dome, a hard white highlight. */
function lacquer(n: [number, number, number], lx: number, ly: number, alpha: number): string {
  const ll = Math.hypot(lx, ly, 0.55);
  const L: [number, number, number] = [lx / ll, ly / ll, 0.55 / ll];
  const diff = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]);
  const hx = L[0], hy = L[1], hz = L[2] + 1, hl = Math.hypot(hx, hy, hz);
  const spec = Math.max(0, (n[0] * hx + n[1] * hy + n[2] * hz) / hl) ** 70;
  const rim = (1 - n[2]) ** 1.4;
  const v = Math.min(255, 12 + 30 * diff + 150 * spec + 26 * rim) | 0;
  return `rgba(${v},${v},${Math.min(255, v + 2)},${alpha.toFixed(3)})`;
}

export type Variant = 'stage' | 'xray' | 'night';

/** Draws the shell centred on (ox, oy). `callouts` puts the critical findings' labels out to the sides. */
export function drawShell(ctx: CanvasRenderingContext2D, sh: Shell, ox: number, oy: number, fr: Frame, variant: Variant, callouts: boolean): void {
  const { a, b, ri } = sh;
  const dark = variant !== 'stage';
  const INK = dark ? C.paper : C.ink;
  const m = variant === 'stage' ? fr.m : 1;
  const fx = variant === 'night' ? 1 : variant === 'xray' ? 0 : fr.f;
  const rx = variant === 'night' ? 1 : variant === 'xray' ? 0 : fr.r;
  const outline = variant === 'stage' ? smooth(0, 0.16, m) : 1;
  const sweepX = lerp(-a * 1.1, a * 1.1, smooth(0.12, 0.92, m));
  const sweepY = lerp(-b * 1.1, b * 1.1, smooth(0.04, 0.9, rx));
  const pulse = (k: number) => 0.5 + 0.5 * Math.sin(fr.now / 480 + k);

  const path = (p: Plate) => {
    ctx.beginPath();
    p.pts.forEach(([x, y], i) => (i ? ctx.lineTo(ox + x, oy + y) : ctx.moveTo(ox + x, oy + y)));
    ctx.closePath();
  };
  const ellipse = (k: number) => { ctx.beginPath(); ctx.ellipse(ox, oy, a * k, b * k, 0, 0, Math.PI * 2); };

  // under the plates: a faint dome shadow on paper, a faint glow on black
  if (variant === 'stage' && fx > 0) {
    const g = ctx.createRadialGradient(ox, oy + b * 0.08, a * 0.2, ox, oy + b * 0.08, b * 1.12);
    g.addColorStop(0, `rgba(${C.ink},${(0.16 * fx).toFixed(3)})`); g.addColorStop(1, `rgba(${C.ink},0)`);
    ctx.fillStyle = g; ctx.fillRect(ox - a * 1.3, oy - b * 1.3, a * 2.6, b * 2.7);
  }

  const drawPlate = (p: Plate) => {
    const f = p.f;
    const measured = m >= 1 || p.cx < sweepX;
    const sealAt = p.seal * 0.78;
    let k = clamp((fx - sealAt) / 0.18);
    const handoff = !!f?.handoff;
    const proven = rx > 0 && p.cy < sweepY;
    const proveK = clamp((sweepY - p.cy) / (b * 0.25));
    // a hand-off stays open: the report lists it, nobody pretends it closed
    if (handoff && variant !== 'night') k = 0;
    path(p);
    if (k < 1) {
      if (f && measured && !(handoff && fx > sealAt)) {
        const hot = variant === 'xray' ? 0.16 + 0.12 * pulse(p.cx) : (f.critical ? 0.2 : 0.11);
        ctx.fillStyle = `rgba(${variant === 'xray' ? C.sigLit : C.sig},${(hot * (1 - k)).toFixed(3)})`; ctx.fill();
        ctx.strokeStyle = `rgba(${variant === 'xray' ? C.sigLit : C.sig},${(0.92 * (1 - k)).toFixed(3)})`; ctx.lineWidth = 1.1; ctx.stroke();
      } else if (handoff && fx > sealAt && k < 1) {
        ctx.setLineDash([3, 3]); ctx.strokeStyle = `rgba(${INK},${(0.75 * (1 - k)).toFixed(3)})`; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = `rgba(${INK},${((dark ? 0.16 : 0.32) * outline * (1 - k)).toFixed(3)})`; ctx.lineWidth = 0.9; ctx.stroke();
      }
    }
    if (k > 0) {
      ctx.fillStyle = lacquer(p.n, fr.light[0], fr.light[1], k); ctx.fill();
      ctx.strokeStyle = `rgba(${C.paper},${(0.2 * k).toFixed(3)})`; ctx.lineWidth = 0.8; ctx.stroke();
    }
    // centre marks: a red dot on a finding, a hollow one on a hand-off, a tick once proven
    if (f && measured && variant !== 'night') {
      const d = Math.max(2.2, sh.s * 0.12);
      if (proven && rx > 0 && !handoff) {
        const t = easeOut(proveK);
        ctx.strokeStyle = `rgba(${C.doneLit},${t.toFixed(3)})`; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(ox + p.cx - d * 1.6, oy + p.cy); ctx.lineTo(ox + p.cx - d * 0.4, oy + p.cy + d * 1.2); ctx.lineTo(ox + p.cx + d * 1.8, oy + p.cy - d * 1.3); ctx.stroke();
      } else if (handoff && fx > sealAt) {
        ctx.beginPath(); ctx.arc(ox + p.cx, oy + p.cy, d, 0, Math.PI * 2); ctx.strokeStyle = `rgba(${INK},0.8)`; ctx.lineWidth = 1; ctx.stroke();
      } else if (k < 0.6) {
        ctx.beginPath(); ctx.arc(ox + p.cx, oy + p.cy, d * (f.critical ? 1.3 : 1), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${variant === 'xray' ? C.sigLit : C.sig},${(1 - k / 0.6).toFixed(3)})`; ctx.fill();
      }
      // the seal lands with a ring
      if (k > 0 && k < 1 && !handoff) {
        ctx.beginPath(); ctx.arc(ox + p.cx, oy + p.cy, sh.s * (0.4 + 1.1 * easeOut(k)), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${C.ink},${(0.5 * (1 - k)).toFixed(3)})`; ctx.lineWidth = 1; ctx.stroke();
      }
    }
  };

  ctx.save(); ellipse(ri); ctx.clip();
  for (const p of sh.plates) if (!p.marginal) drawPlate(p);
  ctx.restore();
  for (const p of sh.plates) if (p.marginal) drawPlate(p);

  // the rims
  ctx.lineWidth = 1.4; ctx.strokeStyle = `rgba(${INK},${((dark ? 0.35 : 0.9) * outline).toFixed(3)})`; ellipse(1); ctx.stroke();
  ctx.lineWidth = 0.8; ctx.strokeStyle = `rgba(${INK},${((dark ? 0.18 : 0.45) * outline).toFixed(3)})`; ellipse(ri); ctx.stroke();

  // the measuring sweep (red, left to right) and the recheck (green, top to bottom)
  if (variant === 'stage' && m > 0.1 && m < 0.98) {
    const x = ox + sweepX;
    const g = ctx.createLinearGradient(x - 70, 0, x, 0);
    g.addColorStop(0, `rgba(${C.sig},0)`); g.addColorStop(1, `rgba(${C.sig},0.14)`);
    ctx.fillStyle = g; ctx.fillRect(x - 70, oy - b * 1.15, 70, b * 2.3);
    ctx.fillStyle = `rgba(${C.sig},0.95)`; ctx.fillRect(x - 0.5, oy - b * 1.15, 1, b * 2.3);
  }
  if (variant === 'stage' && rx > 0.02 && rx < 0.97) {
    const y = oy + sweepY;
    const g = ctx.createLinearGradient(0, y - 60, 0, y);
    g.addColorStop(0, `rgba(${C.sig},0)`); g.addColorStop(1, `rgba(${C.sig},0.22)`);
    ctx.fillStyle = g; ctx.fillRect(ox - a * 1.15, y - 60, a * 2.3, 60);
    ctx.fillStyle = `rgba(${C.sig},1)`; ctx.fillRect(ox - a * 1.15, y - 0.5, a * 2.3, 1);
  }

  if (variant === 'night') return;

  // critical findings: callouts out to the sides, or their scores on the plates when there is no room
  for (const p of sh.plates) {
    const f = p.f;
    if (!f?.critical) continue;
    const measured = m >= 1 || p.cx < sweepX;
    if (!measured) continue;
    const proven = rx > 0 && p.cy < sweepY;
    const sealed = fx > p.seal * 0.78 + 0.05;
    const color = variant === 'xray' ? C.sigLit : proven ? C.done : sealed ? C.ink : C.sig;
    const text = variant === 'xray' ? f.label : proven ? f.proof ?? '' : sealed ? f.sealed ?? '' : f.label;
    const appear = variant === 'stage' ? clamp((sweepX - p.cx) / (a * 0.3) + (m >= 1 ? 1 : 0)) : 1;
    ctx.globalAlpha = appear;
    if (callouts) {
      const side = f.side ?? 1;
      const ex = ox + side * (a + 18), tx = ox + side * (a + 30), y = oy + p.cy;
      ctx.strokeStyle = `rgba(${color},0.85)`; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(ox + p.cx, oy + p.cy); ctx.lineTo(ex, y); ctx.lineTo(tx - side * 4, y); ctx.stroke();
      ctx.beginPath(); ctx.arc(ox + p.cx, oy + p.cy, 2.2, 0, Math.PI * 2); ctx.fillStyle = `rgba(${color},1)`; ctx.fill();
      ctx.textAlign = side < 0 ? 'right' : 'left'; ctx.textBaseline = 'alphabetic';
      ctx.font = `600 22px ${SANS}`; ctx.fillStyle = `rgba(${color},1)`;
      ctx.fillText(proven ? '✓' : f.score.toFixed(1), tx, y + 2);
      ctx.font = `500 12px ${SANS}`;
      ctx.fillText(text, tx, y + 18);
    } else if (!sealed || variant === 'xray') {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `600 ${Math.max(11, sh.s * 0.4).toFixed(0)}px ${SANS}`;
      ctx.fillStyle = variant === 'xray' ? `rgba(${C.paper},0.95)` : `rgba(${C.ink},1)`;
      ctx.fillText(f.score.toFixed(1), ox + p.cx, oy + p.cy - sh.s * 0.42);
    }
    ctx.globalAlpha = 1;
  }
}
