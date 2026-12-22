import { clamp, lerp, reduced, smooth, tick } from './motion';
import { PLAIN, ShellGL, type Look, type Pose, type Touch } from './shell';
import { isDev, onVoice } from './voice';

/*
  The shell, drawn live. It has five places on the page, and each one is an ordinary block that scrolls like any other:

    hero    lacquered; a bot wanders over it lifting plates, until your finger takes over
    view    lacquer below the blue line, x-ray above it
    fix     the sample shop: open with bots getting in, or sealed with bots bouncing off
    promises  shut tight, on blue
    close   the sealed shell, turning in the dark

  One canvas serves them all. It is moved into whichever is on screen, so scrolling never waits for a frame, and
  nothing here reads or changes the scroll position. It centres itself on the [data-room] element; in the hero it sits
  under the words and runs off the bottom edge.
*/
const q = <T extends Element>(s: string, root: ParentNode = document) => root.querySelector<T>(s);
const FIXES: Record<string, [string, string]> = {
  '/.env served as text': ['Blocked', '/.env 403'],
  'wp-config.php.bak public': ['Blocked', 'config copy 403'],
  'server login public': ['Blocked', 'server login 403'],
  'File Manager 6.8, KEV': ['Updated', 'File Manager 6.9'],
};
type Place = 'hero' | 'view' | 'fix' | 'promises' | 'close';

export function startWorld(): void {
  const box = q<HTMLElement>('[data-gl]'), canvas = box && q<HTMLCanvasElement>('canvas', box);
  const chipsBox = box && q<HTMLElement>('[data-chips]', box), leads = box && q<SVGSVGElement>('[data-leads]', box);
  const scenes = [...document.querySelectorAll<HTMLElement>('[data-scene]')], hero = scenes[0];
  if (!box || !canvas || !chipsBox || !leads || !hero) return;
  let shell = ShellGL.create(canvas);
  const plates = shell?.plates ?? [];

  // the labels: one follows the bot or the finger, four more hold on to the worst findings
  const chip = () => { const el = document.createElement('p'), b = document.createElement('b'), s = document.createElement('span'); el.className = 'chip'; el.append(b, s); chipsBox.append(el); return { el, b, s, w: 0, text: '' }; };
  type Chip = ReturnType<typeof chip>;
  const say = (c: Chip, lead: string, text: string) => { if (c.text !== lead + text) { c.text = lead + text; c.b.textContent = lead; c.s.textContent = text; c.w = c.el.offsetWidth; } };
  const score = (n: number) => n.toFixed(1);
  const label = (text: string) => (isDev() ? text : PLAIN[text] ?? text);
  const finger = chip();
  const worst = plates.filter(p => p.type === 2).map(p => { const l = document.createElementNS('http://www.w3.org/2000/svg', 'line'); leads.append(l); return { p, c: chip(), l }; });

  let host: HTMLElement = hero, place: Place = 'hero', W = 0, H = 0, wordsEnd = 0, wide = false, dpr = Math.min(devicePixelRatio || 1, 2);
  let base: Pose = { x: 0, y: 0, unit: 1, rx: 0, ry: 0, rz: 0, explode: 0, seal: 0, glow: 1 }, current = base;
  const TILT: Record<Place, [number, number, number]> = { hero: [-0.82, 0.12, 0.5], view: [-0.4, -0.2, 0.12], fix: [-0.4, -0.12, 0.14], promises: [-0.55, -0.35, 0.3], close: [-0.7, 0, 0.5] };

  const measure = () => {
    W = host.clientWidth; H = host.clientHeight; wide = W >= 960 || (innerHeight <= 520 && W > innerHeight * 1.4);
    if (!W || !H) return;
    const [rx, ry, rz] = TILT[place];
    let x = W * 0.745, y = H * 0.5, unit = Math.min(W * 0.235, H * 0.43);
    wordsEnd = 0;
    if (place === 'hero') {
      const say = q<HTMLElement>('.hero__say', host);
      if (!wide && say) { const m = Math.min(W, innerHeight * 0.62); wordsEnd = say.offsetTop + say.offsetHeight; x = W * 0.56; y = wordsEnd + 30 + m * 0.5; unit = m * 0.62; }
    } else {
      const room = q<HTMLElement>('[data-room]', host);
      if (!room) return;
      const a = host.getBoundingClientRect(), r = room.getBoundingClientRect();
      x = r.left - a.left + r.width / 2; y = r.top - a.top + r.height / 2;
      unit = place === 'fix' ? Math.min(r.width, r.height) * 0.36 : place === 'view' ? Math.min(r.width * 0.42, r.height * 0.42) : place === 'promises' ? r.width * (wide ? 0.62 : 0.5) : Math.min(r.width * 0.46, r.height * 0.5);
    }
    base = { x, y, unit, rx, ry, rz, explode: 0, seal: place === 'close' || place === 'promises' ? 1 : 0, glow: 1 };
    shell?.resize(W, H, dpr);
    leads.setAttribute('viewBox', `0 0 ${W} ${H}`);
    wake();
  };
  const settle = (el: HTMLElement) => {
    if (el !== host) { host = el; place = el.dataset.scene as Place; el.prepend(box); finger.el.classList.remove('is-on'); }
    measure();
  };

  // ---- the finger: it lifts plates where it lands and turns the shell sideways; it never blocks scrolling
  const touch: Touch = { x: 0, y: 0, on: 0 };
  let held: { x: number; y: number } | null = null, heldUntil = 0, yaw = 0, spin = 0, bot = 0, botAt = 0;
  let burstAt = -1e9, down = { x: 0, y: 0 };
  const bugs = plates.filter(p => p.type < 3 && p.score > 3.5 && p.y > -0.75);
  const at = (e: PointerEvent) => { const r = hero.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  hero.addEventListener('pointerdown', e => { held = at(e); down = { x: e.clientX, y: e.clientY }; heldUntil = Infinity; tick(); wake(); });
  hero.addEventListener('pointermove', e => {
    const p = at(e);
    if ((e.pointerType !== 'mouse' || e.buttons) && held) { spin = ((p.x - held.x) / W) * 2.4; yaw += spin; }
    held = p; heldUntil = e.pointerType === 'mouse' && !e.buttons ? performance.now() + 2500 : Infinity;
    wake();
  });
  // a tap bursts the shell open; it pulls itself together again
  hero.addEventListener('pointerup', e => { if (!reduced() && !(e.target as Element).closest('button, a') && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 9) { burstAt = performance.now(); tick(22); } });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave'] as const) hero.addEventListener(t, () => { heldUntil = performance.now() + 900; });
  const light: [number, number] = [-0.5, 0.6], aim: [number, number] = [-0.5, 0.6];
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { aim[0] = (e.clientX / innerWidth - 0.5) * 1.6; aim[1] = 0.8 - (e.clientY / innerHeight) * 0.9; } }, { passive: true });

  // ---- before and after: the page's switch sets the class, the shell follows
  let seal = 0;
  const fixScene = scenes.find(s => s.dataset.scene === 'fix');
  // under reduced motion there is no running loop, so draw again once the line has landed
  document.addEventListener('carapace:sides', () => { wake(); setTimeout(() => wake(), 80); });

  // ---- the loop. It sleeps when none of its places is on screen
  const showing = new Set<HTMLElement>();
  let raf = 0, last = 0, slow = 0, frames = 0, born = 0;
  const look: Look = { line: -99, xAbove: 0, xBelow: 0, bgAbove: 0, bgBelow: 1, tick: 0, lineOn: 0 };

  const frame = (now: number) => {
    raf = 0;
    const gl = shell;
    if (!gl || !W || document.hidden || !showing.has(host)) return;
    if (!gl.ready()) { wake(); return; }
    const still = reduced(), dt = Math.min(50, now - last || 16), dev = isDev();
    last = now;
    if (!born) born = now;
    const intro = still ? 0 : 1 - smooth(0, 1100, now - born);
    current = { ...base };

    if (place === 'hero') {
      const boom = clamp((now - burstAt) / 1700), burst = still ? 0 : (1 - Math.exp(-boom * 26)) * Math.pow(1 - boom, 2.4);
      current.explode = intro * 0.95 + burst * 1.25; current.rz += intro * 0.7;
      if (!still) {
        spin *= 0.94; if (!Number.isFinite(heldUntil)) spin *= 0.6; else yaw += spin;
        yaw *= 0.995;
        current.rz += yaw + Math.sin(now / 5200) * 0.07; current.ry += Math.sin(now / 3700) * 0.06;
      }
      gl.setPose(current);
      let tx = touch.x, ty = touch.y, k = 0.1;
      if (held && now < heldUntil) { [tx, ty] = gl.pick(current, held.x, held.y); k = 0.28; } else if (bugs.length) {
        held = null;
        if (!still && now > botAt && now - born > 800) {
          botAt = now + 1800;
          // the next finding whose label has clear space: on the screen, below the words, above the dock
          for (let i = 0; i < bugs.length; i += 1) {
            bot = (bot + 5) % bugs.length;
            const b = bugs[bot], [px, py] = gl.project(current, b.x, b.y, b.z);
            if (px > 40 && px < W - 40 && py > wordsEnd + 66 && py < H - 20) break;
          }
        }
        tx = bugs[bot].x; ty = bugs[bot].y; if (still) k = 1;
      }
      touch.x = lerp(touch.x, tx, k); touch.y = lerp(touch.y, ty, k);
      touch.on = lerp(touch.on, Math.hypot(tx, ty / 1.2) > 1.15 || (!still && now - born < 700) ? 0 : 1, still ? 1 : 0.12);
      let near = null, d = 0.24;
      for (const p of gl.plates) { const e = Math.hypot(p.x - touch.x, p.y - touch.y); if (p.score && e < d) { d = e; near = p; } }
      if (near) {
        say(finger, score(near.score), label(near.label));
        const [px, py] = gl.project(current, near.x, near.y, near.z + 0.3);
        finger.el.style.transform = `translate(${clamp(px - finger.w / 2, 12, W - finger.w - 12).toFixed(1)}px,${Math.max(wordsEnd + 10, py - 62).toFixed(1)}px)`;
      }
      finger.el.classList.toggle('is-on', !!near && touch.on > 0.5);
      Object.assign(look, { line: -99, lineOn: 0, xBelow: dev ? 1 : 0, bgBelow: dev ? 0 : 1, tick: 0 });
      draw(gl, now, still, still ? 0 : wide ? 1 : 0.62, burst);
    } else {
      touch.on = 0;
      let cut = -99;
      if (place === 'view') {
        // the line's height is a style in transition, so the words and the shell change on the same pixel
        cut = (parseFloat(getComputedStyle(host).getPropertyValue('--cut')) / 100) * H;
        if (!still) { current.ry += Math.sin(now / 3000) * 0.14; current.rz += Math.sin(now / 4600) * 0.1; }
      } else if (place === 'fix') {
        const goal = fixScene?.classList.contains('is-after') ? 1 : 0;
        seal = still ? goal : clamp(seal + Math.sign(goal - seal) * dt / 1500);
        if (Math.abs(goal - seal) < 0.01) seal = goal;
        const open = 1 - smooth(0, 0.6, seal);
        current.seal = seal * 1.02; current.explode = still ? 0.5 * (1 - goal) : 0.62 * open + 0.06 * open * Math.sin(now / 900);
        if (!still) { current.ry += Math.sin(now / 3000) * 0.1; current.rz += Math.sin(now / 4600) * 0.06; }
      } else if (place === 'promises') { if (!still) { current.ry += Math.sin(now / 3400) * 0.16; current.rz += now / 14000; } } else if (!still) { current.rz += now / 9000; current.ry = Math.sin(now / 4000) * 0.18; }
      gl.setPose(current);
      // on the sealed shop, each fixed plate carries a tick
      Object.assign(look, { line: place === 'fix' ? H + 99 : place === 'view' ? cut : -99, xAbove: 1, xBelow: 0, bgBelow: place === 'view' ? 1 : 0, lineOn: place === 'view' && cut > 1 && cut < H - 1 ? 1 : 0, tick: place === 'fix' && seal > 0.75 ? 1 : 0 });
      draw(gl, now, still, still ? 0 : place === 'fix' || place === 'view' ? (wide ? 1 : 0.7) : 0.3, 0);
    }
    pins(gl);

    // a phone that can't keep up gets fewer pixels, not fewer frames
    frames += 1; if (frames > 30) slow = slow * 0.95 + dt * 0.05;
    if (frames > 90 && slow > 24 && dpr > 1) { dpr = Math.max(1, dpr * 0.75); frames = 0; slow = 0; gl.resize(W, H, dpr); }
    if (!still) wake();
  };

  const draw = (gl: ShellGL, now: number, still: boolean, bots: number, burst: number) => {
    light[0] = lerp(light[0], aim[0], 0.06); light[1] = lerp(light[1], aim[1], 0.06);
    const drift: [number, number] = still ? light : [light[0] + Math.sin(now / 2600) * 0.22, light[1] + Math.cos(now / 3300) * 0.12];
    gl.draw(now / 1000, current, look, touch, drift, bots, burst);
    canvas.classList.add('is-on');
  };

  /** The four worst findings, labelled: open, then fixed. No two labels share a row. */
  const pins = (gl: ShellGL) => {
    const on = place === 'fix';
    const rows: { c: Chip; l: SVGLineElement; x: number; y: number; px: number; py: number; left: boolean }[] = [];
    worst.forEach(({ p, c, l }) => {
      c.el.classList.toggle('is-on', on); l.style.opacity = on ? '1' : '0';
      if (!on) return;
      const done = seal > 0.6, lift = 0.05 + current.explode * (1 - clamp(seal * 1.4)) * 0.55, out = 1 + current.explode * 0.42;
      const [px, py] = gl.project(current, p.x * out, p.y * out, p.z + lift);
      say(c, done ? '✓' : score(p.score), done ? FIXES[p.label][isDev() ? 1 : 0] : label(p.label));
      c.el.classList.toggle('is-done', done);
      const left = p.x < 0, x = left ? Math.max(12, current.x - current.unit * 1.75 - c.w) : Math.min(W - c.w - 12, current.x + current.unit * 1.75);
      rows.push({ c, l, x, y: py + (p.y > 0 ? -34 : 34) * (wide ? 0.4 : 1), px, py, left });
      l.style.stroke = done ? '#f3f3f1' : '';
    });
    rows.sort((a, b) => a.y - b.y).forEach((r, i) => { if (i) r.y = Math.max(r.y, rows[i - 1].y + 40); });
    for (const { c, l, x, y, px, py, left } of rows) {
      c.el.style.transform = `translate(${x.toFixed(1)}px,${(y - 15).toFixed(1)}px)`;
      l.setAttribute('x1', px.toFixed(1)); l.setAttribute('y1', py.toFixed(1)); l.setAttribute('x2', (left ? x + c.w - 4 : x + 4).toFixed(1)); l.setAttribute('y2', y.toFixed(1));
    }
  };
  const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };

  const seen = new IntersectionObserver(list => {
    for (const e of list) { if (e.isIntersecting) showing.add(e.target as HTMLElement); else showing.delete(e.target as HTMLElement); }
    // the places are far apart; if a tall screen shows two, the one the shell is in keeps it
    if (!showing.has(host)) { const next = scenes.find(s => showing.has(s)); if (next) settle(next); } else wake();
  }, { rootMargin: '120px 0px' });
  scenes.forEach(s => seen.observe(s));
  const resized = new ResizeObserver(measure);
  scenes.forEach(s => resized.observe(s));
  document.addEventListener('visibilitychange', wake);
  onVoice(() => { finger.text = ''; worst.forEach(w => { w.c.text = ''; }); measure(); });
  document.fonts?.ready.then(() => { finger.text = ''; measure(); });
  // phones drop the graphics context when an app switch needs the memory: the page goes on, and the shell returns
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); shell = null; canvas.classList.remove('is-on'); });
  canvas.addEventListener('webglcontextrestored', () => { shell = ShellGL.create(canvas); measure(); });
}
