import { C, SANS, clamp, fitCanvas, lerp, reduced, smooth, whileVisible } from '../motion';
import { buildShell, drawShell, type Shell } from './shell';

/*
  Pl. II. On a wide screen the section is several screens tall and its stage sticks while you scroll through
  it; how far you are decides what the stage shows. The measuring sweep starts by itself, from a shell that is
  already drawn, so arriving here never shows an empty canvas. Then Crucible seals the shell from the spine
  outwards, and the recheck runs down it and ticks what is fixed. The three hand-offs stay dashed and open.
  On a narrow screen nothing sticks: the drawing plays as it passes and the three acts follow as panels.
  Under reduced motion each act is shown finished. The numbers match the sample files in public/samples.
*/
const FOUND = 24, SEALED = 21, LEFT = FOUND - SEALED;
const SWEEP_MS = 1800;

export function startSpecimen(section: HTMLElement): void {
  const canvas = section.querySelector<HTMLCanvasElement>('[data-shell]');
  if (!canvas) return;
  const acts = [...section.querySelectorAll<HTMLElement>('[data-act]')];
  const words = [...section.querySelectorAll<HTMLElement>('[data-act-word]')];
  const rail = section.querySelector<HTMLElement>('[data-rail]');

  let w = 0, h = 0, ox = 0, oy = 0, callouts = false;
  let shell: Shell = buildShell(100);
  const ctx = fitCanvas(canvas, (W, H) => {
    w = W; h = H;
    callouts = W >= 600;
    let a = callouts ? Math.min((W - 420) / 2, (H - 120) / 2.4) : Math.min(W * 0.43, (H - 110) / 2.4);
    if (callouts && a < 120) { callouts = false; a = Math.min(W * 0.43, (H - 110) / 2.4); }
    shell = buildShell(Math.max(50, a));
    ox = W / 2; oy = H / 2 - 4;
    requestAnimationFrame(t => paint(t));
  });

  let target: [number, number] | null = null;
  const light: [number, number] = [-0.6, -0.5];
  canvas.addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect();
    target = [clamp((e.clientX - r.left - ox) / shell.a, -1.4, 1.4), clamp((e.clientY - r.top - oy) / shell.b, -1.4, 1.4)];
  });
  canvas.addEventListener('pointerleave', () => { target = null; });

  const narrow = matchMedia('(max-width: 959px)');
  let act = -1, began = 0;
  const setAct = (i: number) => {
    if (i === act) return;
    act = i;
    acts.forEach((el, k) => el.classList.toggle('is-on', k === i));
    words.forEach((el, k) => el.classList.toggle('is-on', k === i));
  };

  const progress = () => {
    if (narrow.matches) {
      const r = canvas.getBoundingClientRect();
      return clamp((innerHeight * 0.55 - r.top) / (innerHeight * 0.55));
    }
    const r = section.getBoundingClientRect();
    return clamp(-r.top / Math.max(1, r.height - innerHeight));
  };

  const hud = (left: string, right: string, rightRGB: string, exposed: number) => {
    ctx.font = `500 12px ${SANS}`; ctx.textBaseline = 'top';
    const narrow = ctx.measureText(left).width + ctx.measureText(right).width + 24 > w;
    if (!narrow) { ctx.textAlign = 'left'; ctx.fillStyle = `rgba(${C.ink},0.6)`; ctx.fillText(left, 0, 4); }
    ctx.textAlign = narrow ? 'left' : 'right'; ctx.fillStyle = `rgba(${rightRGB},1)`; ctx.fillText(right, narrow ? 0 : w, 4);
    // a dimension line under the shell, stating what is still exposed
    const y = oy + shell.b + 26, x1 = ox - shell.a, x2 = ox + shell.a;
    if (y > h - 6) return;
    ctx.strokeStyle = `rgba(${C.ink},0.55)`; ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x1, y - 6); ctx.lineTo(x1, y + 6); ctx.moveTo(x2, y - 6); ctx.lineTo(x2, y + 6);
    ctx.moveTo(x1, y); ctx.lineTo(ox - 64, y); ctx.moveTo(ox + 64, y); ctx.lineTo(x2, y);
    ctx.moveTo(x1 + 6, y - 3.5); ctx.lineTo(x1, y); ctx.lineTo(x1 + 6, y + 3.5);
    ctx.moveTo(x2 - 6, y - 3.5); ctx.lineTo(x2, y); ctx.lineTo(x2 - 6, y + 3.5);
    ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = `rgba(${exposed > 0 ? C.sig : C.done},1)`;
    ctx.fillText(`${String(exposed).padStart(2, '0')} open`, ox, y);
  };

  const paint = (now: number) => {
    if (!w) return;
    const p = progress();
    setAct(p < 0.34 ? 0 : p < 0.68 ? 1 : 2);
    rail?.style.setProperty('--p', p.toFixed(4));
    // the sweep runs on its own clock, from the first frame the section is really in view
    if (!began && section.getBoundingClientRect().top < innerHeight * 0.6) began = now;
    let m = p > 0.34 ? 1 : 0.35 + 0.65 * (began ? smooth(0, 1, (now - began) / SWEEP_MS) : 0), f = smooth(0.36, 0.64, p), r = smooth(0.7, 0.95, p);
    if (reduced()) { m = 1; f = p >= 0.34 ? 1 : 0; r = p >= 0.68 ? 1 : 0; }
    const lt = target ?? [Math.cos(now / 2600) * 0.75, Math.sin(now / 3300) * 0.45 - 0.35];
    light[0] = lerp(light[0], lt[0], 0.08); light[1] = lerp(light[1], lt[1], 0.08);
    ctx.clearRect(0, 0, w, h);
    drawShell(ctx, shell, ox, oy, { m, f, r, now, light }, 'stage', callouts);
    const found = Math.round(FOUND * smooth(0.12, 0.92, m));
    const sealed = Math.round(SEALED * clamp(f / 0.96));
    const proven = Math.round(SEALED * smooth(0.04, 0.9, r));
    const open = f <= 0 ? found : FOUND - sealed;
    const label = 'Fig. 2  harborlane.example, top view';
    if (r > 0) hud(label, proven >= SEALED ? `Recheck  ${SEALED} proven, ${LEFT} low left` : `Recheck  ${String(proven).padStart(2, '0')}/${SEALED}`, C.done, open);
    else if (f > 0) hud(label, `Sealing  ${String(sealed).padStart(2, '0')}/${SEALED}, ${LEFT} hand-off`, C.ink, open);
    else hud(label, `Measuring  ${String(found).padStart(2, '0')} found`, C.sig, open);
  };

  whileVisible(section, paint, '0px');
  setAct(0);
}
