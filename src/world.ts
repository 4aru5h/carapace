import { clamp, lerp, reduced, smooth, tick } from './motion';
import { PLAIN, ShellGL, shutterUnit, type Look, type Pose, type Touch } from './shell';
import { isDev, onVoice } from './voice';

/*
  Scroll drives everything here. One loop reads the scroll position once, works out where the blue line is and how
  the shell stands, then writes transforms and uniforms. No layout is read while scrolling: the section positions
  are measured on resize. The loop sleeps whenever a solid section covers the world.

    hero       lacquered shell; a bot wanders over it lifting plates, until your finger takes over
    view       the line comes down: white to black, lacquer to x-ray
    specimen   measured (the shell opens), sealed (plates slam shut), proven (the line again: black to white)
    terms      the shutter closes a ring for each rule
    close      the sealed shell, turning in the dark
*/
const q = <T extends Element>(s: string, root: ParentNode = document) => root.querySelector<T>(s);
const all = <T extends Element>(s: string, root: ParentNode = document) => [...root.querySelectorAll<T>(s)];
const FOUND = 24, SEALED = 21;
const FIXES: Record<string, [string, string]> = {
  '/.env served as text': ['blocked at the edge', '403 · was 9.1'],
  'wp-config.php.bak public': ['blocked at the edge', '403 · was 9.1'],
  'server login public': ['blocked at the edge', '403 · was 9.1'],
  'File Manager 6.8, KEV': ['updated to 6.9', '6.9 · was 9.8'],
};
const FIXES_PLAIN: Record<string, [string, string]> = Object.fromEntries(Object.entries(FIXES).map(([k, [a, b]]) => [k, [a.startsWith('updated') ? 'Now updated' : 'Now blocked', `${a.startsWith('updated') ? 'Updated' : 'Blocked'} · ${b.split(' · ')[1]}`]]));
/** A finding in the words of whoever is reading. */
const label = (text: string) => (isDev() ? text : PLAIN[text] ?? text);
const fixed = (text: string) => (isDev() ? FIXES : FIXES_PLAIN)[text];
type Box = { top: number; bottom: number };
type Key = [at: number, pose: Pose];

const setText = (el: Element | null, text: string) => { if (el && el.textContent !== text) el.textContent = text; };
const mix = (a: Pose, b: Pose, t: number): Pose => {
  const out = { ...a };
  (Object.keys(a) as (keyof Pose)[]).forEach(k => { out[k] = lerp(a[k], b[k], t); });
  return out;
};

export function startWorld(): void {
  const canvas = q<HTMLCanvasElement>('[data-shell]'), hero = q<HTMLElement>('[data-touch]');
  const view = q<HTMLElement>('[data-view]'), spec = q<HTMLElement>('[data-specimen]');
  const terms = q<HTMLElement>('[data-terms]'), close = q<HTMLElement>('[data-close]');
  const stage = q<HTMLElement>('.view__stage');
  const line = q<HTMLElement>('[data-line]'), chipsBox = q<HTMLElement>('[data-chips]'), leads = q<SVGSVGElement>('[data-leads]');
  const fields = { above: q<HTMLElement>('[data-field="above"]'), below: q<HTMLElement>('[data-field="below"]') };
  if (!canvas || !hero || !view || !spec || !terms || !close || !stage || !line || !chipsBox || !leads || !fields.above || !fields.below) return;
  let shell = ShellGL.create(canvas);
  const plates = shell?.plates ?? [];
  const root = document.documentElement;

  const acts = all<HTMLElement>('[data-act]', spec), words = all<HTMLElement>('[data-word]', spec);
  const scoreEl = q('[data-score]', spec), noteEl = q('[data-score-note]', spec);
  const rules = all<HTMLElement>('[data-term]', terms), ruleN = q('[data-term-n]', terms);
  const wipes = (el: HTMLElement) => all<HTMLElement>('[data-wipe]', el).map(outer => ({ outer, inner: outer.firstElementChild as HTMLElement, above: outer.dataset.wipe === 'above', last: NaN }));
  const viewWipes = wipes(view), specWipes = wipes(spec);

  // one chip follows the bot or the finger; four more hold on to the critical findings
  const widths = new Map<string, number>();
  const chip = () => { const el = document.createElement('p'), b = document.createElement('b'), s = document.createElement('span'); el.className = 'chip'; el.append(b, s); chipsBox.append(el); return { el, b, s, w: 0, text: '' }; };
  type Chip = ReturnType<typeof chip>;
  const say = (c: Chip, score: string, text: string) => { if (c.text !== score + text) { c.text = score + text; c.b.textContent = score; c.s.textContent = text; let w = widths.get(c.text); if (w === undefined) { w = c.el.offsetWidth; widths.set(c.text, w); } c.w = w; } };
  const finger = chip();
  const critical = plates.filter(p => p.type === 2).map(p => {
    const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    leads.append(l);
    return { p, c: chip(), l };
  });

  let W = 0, H = 0, S = 0, wide = false, clearY = 0, wordsEnd = 0;
  let box: Record<'hero' | 'view' | 'spec' | 'terms' | 'close', Box>;
  let actTop: number[] = [], keys: Key[] = [], closePose: Pose;
  const rect = (el: Element): Box => { const r = el.getBoundingClientRect(); return { top: r.top + scrollY, bottom: r.bottom + scrollY }; };

  const pose = (x: number, y: number, unit: number, rx: number, ry: number, rz: number, explode = 0, seal = 0, glow = 1): Pose => ({ x, y, unit, rx, ry, rz, explode, seal, glow });
  const measure = () => {
    W = root.clientWidth; H = canvas.clientHeight || innerHeight; S = stage.clientHeight; wide = W >= 960 || (S <= 520 && W > S * 1.4);
    const lead = q<HTMLElement>('.hero__say', hero);
    const head = lead ? lead.offsetTop + lead.offsetHeight : S * 0.6; // where the phone's words end
    wordsEnd = wide ? 0 : head + 10;
    clearY = wide ? S * 0.16 : head + 66;
    box = { hero: rect(hero), view: rect(view), spec: rect(spec), terms: rect(terms), close: rect(close) };
    actTop = acts.map(a => rect(a).top);
    const m = Math.min(W, S * 0.62);
    const heroPose = wide ? pose(W * 0.745, S * 0.5, Math.min(W * 0.235, S * 0.41), -0.72, 0.1, 0.5) : pose(W * 0.56, head + m * 0.5, m * 0.62, -0.9, 0.12, 0.5);
    const viewPose = wide ? pose(W * 0.73, S * 0.5, Math.min(W * 0.19, S * 0.34), -0.35, -0.3, 0.12) : pose(W * 0.5, S * 0.665, Math.min(W * 0.39, S * 0.2), -0.4, 0, 0.1);
    const cx = wide ? W * 0.67 : W * 0.5, cy = wide ? S * 0.5 : S * 0.44, u = wide ? Math.min(W * 0.17, S * 0.31) : Math.min(W * 0.36, S * 0.2);
    const [a0, a1, a2] = actTop;
    keys = [
      [0, heroPose],
      [S * 0.8, { ...heroPose, y: heroPose.y - S * 0.74, rz: 0.9 }], // leaves with the headline
      [box.view.top - S * 0.45, viewPose],
      [box.view.bottom - S * 1.15, { ...viewPose, ry: 0.35 }],
      [a0 + S * 0.05, pose(cx, cy, u, -0.62, -0.25, 0.25, 0.8)],
      [a1 - S * 0.45, pose(cx, cy, u, -0.5, 0.5, 0.5, 1)],
      [a1 + S * 0.35, pose(cx, cy, u * 1.06, -0.25, -0.1, 0.1, 0.55, 1)],
      [a2 - S * 0.4, pose(cx, cy, u * 1.06, -0.12, 0.12, 0, 0, 1)],
      [a2 + S * 0.4, pose(cx, cy, u * 1.06, -0.08, -0.1, 0, 0, 1)],
      [box.spec.bottom, pose(cx, cy - S * 0.1, u * 1.06, -0.5, 0.3, 0.2, 0, 1)],
    ];
    closePose = wide ? pose(W * 0.78, S * 0.46, Math.min(W * 0.22, S * 0.42), -0.7, 0, 0.5, 0, 1) : pose(W * 0.58, S * 0.31, W * 0.5, -0.8, 0, 0.5, 0, 1);
    shell?.resize(W, H, dpr);
    leads.setAttribute('viewBox', `0 0 ${W} ${H}`);
    // every label's width up front, so nothing is measured while scrolling
    for (const p of plates) if (p.score) say(finger, p.score.toFixed(1), label(p.label));
    critical.forEach(({ p, c }) => { const f = fixed(p.label); say(c, '✓', f[1]); say(c, p.score.toFixed(1), f[0]); say(c, p.score.toFixed(1), label(p.label)); });
    wake();
  };

  // ---- the finger: it lifts plates where it lands, turns the shell sideways, and never blocks scrolling
  const touch: Touch = { x: 0, y: 0, on: 0 };
  let held: { x: number; y: number } | null = null, heldUntil = 0, yaw = 0, spin = 0, bot = 0, botAt = 0;
  let current: Pose = pose(0, 0, 1, 0, 0, 0);
  const bugs = plates.filter(p => p.type < 3 && p.score > 3.5 && p.y > -0.75);
  const at = (e: PointerEvent) => { const r = hero.getBoundingClientRect(); return { x: e.clientX, y: e.clientY - Math.min(0, r.top) * 0 }; };
  hero.addEventListener('pointerdown', e => { held = at(e); heldUntil = Infinity; tick(); wake(); });
  hero.addEventListener('pointermove', e => {
    const p = at(e);
    if (e.pointerType !== 'mouse' || e.buttons) { if (held) { spin = ((p.x - held.x) / W) * 2.4; yaw += spin; } }
    held = p; heldUntil = e.pointerType === 'mouse' && !e.buttons ? performance.now() + 2500 : Infinity;
    wake();
  });
  // a tap bursts the shell open; it pulls itself together again
  let burstAt = -1e9, down = { x: 0, y: 0 };
  hero.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
  hero.addEventListener('pointerup', e => { if (!reduced() && !(e.target as Element).closest('button, a') && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 9) { burstAt = performance.now(); tick(22); } });
  const release = () => { heldUntil = performance.now() + 900; };
  for (const t of ['pointerup', 'pointercancel', 'pointerleave'] as const) hero.addEventListener(t, release);
  const light: [number, number] = [-0.5, 0.6], aim: [number, number] = [-0.5, 0.6];
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { aim[0] = (e.clientX / W - 0.5) * 1.6; aim[1] = 0.8 - (e.clientY / S) * 0.9; } }, { passive: true });

  // ---- the loop
  let dpr = Math.min(devicePixelRatio || 1, 2), raf = 0, last = 0, slow = 0, frames = 0, born = 0;
  const look: Look = { line: -99, xAbove: 1, xBelow: 0, bgAbove: 0, bgBelow: 1, tick: 0, lineOn: 0 };
  const seen = (b: Box, y: number) => y < b.bottom && y + H > b.top;
  const show = (el: Element, on: boolean) => { el.classList.toggle('is-away', !on); };
  const tone = (el: HTMLElement, t: string) => { if (el.dataset.tone !== t) el.dataset.tone = t; };
  const wipe = (list: ReturnType<typeof wipes>, y: number) => {
    for (const w of list) {
      if (w.last === y) continue;
      w.last = y;
      const d = w.above ? y - S : y;
      w.outer.style.transform = `translateY(${d.toFixed(1)}px)`;
      w.inner.style.transform = `translateY(${(-d).toFixed(1)}px)`;
    }
  };

  const frame = (now: number) => {
    raf = 0;
    if (!W) return;
    const gl = shell;
    const y = scrollY, still = reduced(), dt = Math.min(50, now - last || 16);
    last = now;
    const on = seen(box.hero, y) || seen(box.view, y) || seen(box.spec, y) || seen(box.terms, y) || seen(box.close, y);
    // the canvas stays put when a solid section covers it: hiding it would make the phone set it up again
    show(chipsBox, on && !!gl); show(leads, on && !!gl);
    if (!on || document.hidden) { line.style.visibility = 'hidden'; return; }
    const dev = isDev();
    const boom = clamp((now - burstAt) / 1700), burst = still ? 0 : (1 - Math.exp(-boom * 26)) * Math.pow(1 - boom, 2.4);
    const scene = y > box.terms.bottom ? 'close' : y >= box.spec.bottom ? 'terms' : 'main';

    // the blue line, twice: down through the shop's page, and down again for the recheck
    const travel = (v: number) => (still ? (v > 0.5 ? S + 9 : -9) : lerp(-9, S + 9, v));
    const vp = travel(clamp((y - box.view.top - S * 0.12) / (box.view.bottom - box.view.top - S * 1.35)));
    const pp = travel(clamp((y - actTop[2] + S * 0.42) / (S * 0.8)));
    const proving = y > actTop[0] - S;
    const ly = scene === 'main' ? (proving ? pp : vp) : -99;
    const live = scene === 'main' && ly > -9 && ly < S + 9;
    line.style.visibility = live ? 'visible' : 'hidden';
    if (live) line.style.transform = `translateY(${ly.toFixed(1)}px)`;
    if (scene === 'main') { wipe(viewWipes, vp); wipe(specWipes, pp); }
    const ends = scene === 'terms' ? ['blue', 'blue'] : scene === 'close' ? ['night', 'night'] : proving ? ['paper', 'night'] : ['night', dev ? 'night' : 'paper'];
    tone(fields.above!, ends[0]); tone(fields.below!, ends[1]);
    fields.above!.style.transform = `translateY(${(ly >= S + 9 ? 0 : ly - H).toFixed(1)}px)`;

    // the acts
    const seal = clamp((y - actTop[1] + S * 0.42) / (S * 0.72));
    if (scene === 'main') {
      const act = y > actTop[1] - S * 0.42 ? 1 : 0;
      words.forEach((el, i) => el.classList.toggle('is-on', i === act));
      setText(scoreEl, seal > 0 ? String(FOUND - Math.round(SEALED * seal)) : '33');
      setText(noteEl, seal > 0 ? 'open' : 'F');
    }

    // the rules
    let iris: number | null = null;
    if (scene === 'terms') {
      const p = clamp((y - box.terms.top) / (box.terms.bottom - box.terms.top - S)), n = Math.min(rules.length - 1, Math.floor(p * rules.length));
      rules.forEach((el, i) => { el.classList.toggle('is-on', i === n); el.classList.toggle('is-past', i < n); });
      if (ruleN && ruleN.textContent !== String(n + 1)) { ruleN.textContent = String(n + 1); tick(10); }
      iris = still ? 0.3 + n * 0.22 : clamp(p * 0.78 + 0.29);
      current = pose(W / 2, S / 2, shutterUnit(W, H), 0, 0, still ? 0.3 : 0.15 + p * 0.5);
    } else if (scene === 'close') {
      current = { ...closePose, y: closePose.y - Math.max(0, y - box.close.top) * 0.95, rz: closePose.rz + (still ? 0 : now / 9000), ry: Math.sin(now / 4000) * (still ? 0 : 0.18) };
    } else {
      let i = keys.findIndex(k => k[0] > y);
      if (i < 0) i = keys.length;
      const a = keys[Math.max(0, i - 1)], b = keys[Math.min(keys.length - 1, i)];
      current = mix(a[1], b[1], a === b ? 0 : smooth(a[0], b[0], y));
      current.seal = still ? (seal > 0.5 ? 1 : 0) : seal * 1.02;
      if (still) current.explode = 0;
      else {
        // plates fly in once, on load
        if (!born && gl?.ready()) born = now;
        const intro = 1 - smooth(0, 1100, born ? now - born : 0);
        current.explode += intro * 0.95 + burst * 1.25; current.rz += intro * 0.7;
        spin *= 0.94; if (!Number.isFinite(heldUntil)) spin *= 0.6; else yaw += spin;
        yaw *= y > S ? 0.94 : 0.995;
        current.rz += yaw + Math.sin(now / 5200) * 0.07; current.ry += Math.sin(now / 3700) * 0.06;
      }
    }

    // who is touching the shell: a finger, or the bot
    const inHero = scene === 'main' && y < S * 0.7 && gl?.ready() ? gl : null;
    if (inHero) {
      inHero.setPose(current);
      let tx = touch.x, ty = touch.y, k = 0.1;
      if (held && now < heldUntil) { [tx, ty] = inHero.pick(current, held.x, held.y); k = 0.28; } else if (bugs.length && !still) {
        held = null;
        if (now > botAt && now - born > 800) {
          botAt = now + 1500;
          // the next finding whose label has clear space: on the screen, below the headline, above the dock
          for (let i = 0; i < bugs.length; i += 1) {
            bot = (bot + 5) % bugs.length;
            const b = bugs[bot], [px, py] = inHero.project(current, b.x, b.y, b.z);
            if (px > 40 && px < W - 40 && py > clearY && py < S - 84) break;
          }
        }
        tx = bugs[bot].x; ty = bugs[bot].y;
      } else if (bugs.length) { tx = bugs[0].x; ty = bugs[0].y; k = 1; }
      touch.x = lerp(touch.x, tx, k); touch.y = lerp(touch.y, ty, k);
      touch.on = lerp(touch.on, Math.hypot(tx, ty / 1.2) > 1.15 || now - born < 700 ? 0 : 1, still ? 1 : 0.12);
      let near = null, d = 0.24;
      for (const p of inHero.plates) { const e = Math.hypot(p.x - touch.x, p.y - touch.y); if (p.score && e < d) { d = e; near = p; } }
      if (near) {
        say(finger, near.score.toFixed(1), label(near.label));
        const [px, py] = inHero.project(current, near.x, near.y, near.z + 0.3);
        finger.el.style.transform = `translate(${clamp(px - finger.w / 2, 12, W - finger.w - 12).toFixed(1)}px,${Math.max(wordsEnd - y, py - 62).toFixed(1)}px)`;
      }
      finger.el.classList.toggle('is-on', !!near && touch.on > 0.5);
    } else { touch.on *= 0.85; finger.el.classList.remove('is-on'); }

    // the four critical findings, labelled while the shell is open
    if (gl) {
      gl.setPose(current);
      const tags = scene === 'main' && y > actTop[0] - S * 0.25 && y < box.spec.bottom - S;
      const rows: { c: Chip; l: SVGLineElement; x: number; y: number; px: number; py: number; left: boolean }[] = [];
      critical.forEach(({ p, c, l }) => {
        c.el.classList.toggle('is-on', tags); l.style.opacity = tags ? '1' : '0';
        if (!tags) return;
        const open = current.explode * (1 - clamp(seal * 1.4)), lift = 0.05 + open * 0.55;
        const [px, py] = gl.project(current, p.x * (1 + open * 0.42), p.y * (1 + open * 0.42), p.z + lift);
        const sealed = seal > 0.45, done = sealed && py < pp;
        say(c, done ? '✓' : p.score.toFixed(1), done ? fixed(p.label)[1] : sealed ? fixed(p.label)[0] : label(p.label));
        c.el.classList.toggle('is-sealed', sealed && !done); c.el.classList.toggle('is-done', done);
        const left = p.x < 0, cxp = wide ? (left ? current.x - current.unit * 1.75 - c.w : Math.min(W - c.w - 24, current.x + current.unit * 1.75)) : (left ? 12 : W - c.w - 12);
        const cyp = py + (p.y > 0 ? -34 : 34) * (wide ? 0.4 : 1);
        rows.push({ c, l, x: cxp, y: cyp, px, py, left });
        l.style.stroke = done ? '#0a0a0a' : sealed ? '#f3f3f1' : '';
      });
      // no two labels on top of each other: each keeps a row of its own
      rows.sort((a, b) => a.y - b.y).forEach((r, i) => { if (i) r.y = Math.max(r.y, rows[i - 1].y + 38); });
      for (const { c, l, x, y: cy, px, py, left } of rows) {
        c.el.style.transform = `translate(${x.toFixed(1)}px,${(cy - 15).toFixed(1)}px)`;
        l.setAttribute('x1', px.toFixed(1)); l.setAttribute('y1', py.toFixed(1)); l.setAttribute('x2', (left ? x + c.w - 4 : x + 4).toFixed(1)); l.setAttribute('y2', cy.toFixed(1));
      }

      if (scene === 'main') {
        look.line = ly; look.lineOn = live ? 1 : 0; look.tick = proving ? 1 : 0;
        look.xAbove = 1; look.xBelow = proving || dev ? 1 : 0; look.bgAbove = proving ? 1 : 0; look.bgBelow = proving || dev ? 0 : 1;
      } else Object.assign(look, { line: -99, lineOn: 0, tick: 0, xAbove: 0, xBelow: 0, bgAbove: 0, bgBelow: 0 });
      light[0] = lerp(light[0], aim[0], 0.06); light[1] = lerp(light[1], aim[1], 0.06);
      const drift: [number, number] = still ? light : [light[0] + Math.sin(now / 2600) * 0.22, light[1] + Math.cos(now / 3300) * 0.12];
      if (gl.ready()) { gl.draw(now / 1000, current, look, touch, drift, iris, still || scene === 'terms' ? 0 : scene === 'close' ? 0.16 : wide ? 1 : 0.62, burst); canvas.classList.add('is-on'); } else if (still) wake();
      // a phone that can't keep up gets fewer pixels, not fewer frames
      frames += 1; if (frames > 30) slow = slow * 0.95 + dt * 0.05;
      if (frames > 90 && slow > 24 && dpr > 1) { dpr = Math.max(1, dpr * 0.75); frames = 0; slow = 0; gl.resize(W, H, dpr); }
    }
    if (!still) wake();
  };
  const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };

  addEventListener('scroll', wake, { passive: true });
  document.addEventListener('visibilitychange', wake);
  let lastW = 0, lastH = 0;
  // the page's height changes as answers open; the phone's own bars showing and hiding change nothing here
  new ResizeObserver(() => {
    const h = document.body.offsetHeight, w = root.clientWidth;
    if (w === lastW && h === lastH) return;
    lastW = w; lastH = h; measure();
  }).observe(document.body);
  onVoice(() => { measure(); });
  document.fonts?.ready.then(() => { widths.clear(); measure(); });
  // phones drop the graphics context when an app switch needs the memory: the page goes on, and the shell returns
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); shell = null; canvas.classList.remove('is-on'); wake(); });
  canvas.addEventListener('webglcontextrestored', () => { shell = ShellGL.create(canvas); shell?.resize(W, H, dpr); wake(); });
}
