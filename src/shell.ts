import { clamp, rng } from './motion';

/*
  The carapace in 3D: a domed field of hexagonal plates inside a ring of long ones, over a blue core. Raw WebGL2,
  no library. Each plate is one instance; the vertex shader moves it, so a frame costs a few uniforms and four
  draw calls. 24 plates are the sample shop's findings (harborlane.example), the same ones as in public/samples.

  Two looks share the geometry, split at one height on the screen (the blue line):
    lacquer  what a customer sees: black, glossy, closed.
    x-ray    what a bot sees: outlines, with every finding lit blue.
  A second, flat field of plates is the shutter behind "We never".
*/

export interface Plate { x: number; y: number; z: number; label: string; score: number; type: number }
/** Everything a frame needs. Screen values are CSS pixels from the top left. */
export interface Pose {
  x: number; y: number; unit: number; rx: number; ry: number; rz: number;
  explode: number; seal: number; glow: number;
}
export interface Look { line: number; xAbove: number; xBelow: number; bgAbove: number; bgBelow: number; tick: number; lineOn: number }
export interface Touch { x: number; y: number; on: number }

const DEPTH = 4.5;
const DOME = 0.5;

const CRITICAL = [
  { score: 9.1, label: '/.env served as text', at: [-0.42, 0.42] },
  { score: 9.1, label: 'wp-config.php.bak public', at: [-0.36, -0.36] },
  { score: 9.1, label: 'server login public', at: [0.42, 0.14] },
  { score: 9.8, label: 'File Manager 6.8, KEV', at: [0.3, -0.52] },
];
/* the three hand-offs stay open after the fix, and the page says so */
const OTHERS: [number, string, boolean?][] = [
  [4.8, 'TLS 1.0'], [3.1, 'cookie without SameSite', true], [4.2, 'HSTS'], [3.3, 'login page cached', true], [4.3, 'framing'],
  [3.1, 'unused subdomain', true], [7.5, '/.git/config public'], [7.5, 'backup.sql public'], [7.5, 'Duplicator 1.3.26, KEV'],
  [5.3, 'login names listed'], [5.4, 'no CSP'], [4.3, 'DMARC p=none'], [3.1, 'SPF ?all'], [3.1, 'nosniff'],
];

/** The same findings in an owner's words, as the sample executive report puts them. */
export const PLAIN: Record<string, string> = {
  '/.env served as text': 'Passwords are public',
  'wp-config.php.bak public': 'Database login is public',
  'server login public': 'Server login is public',
  'File Manager 6.8, KEV': 'Old plugin, known hole',
  'TLS 1.0': 'Old encryption',
  'cookie without SameSite': 'Loose cookie rule',
  'HSTS': 'Secure link not enforced',
  'login page cached': 'Login page left in browsers',
  'framing': 'Fake pages can frame it',
  'unused subdomain': 'Forgotten subdomain',
  '/.git/config public': 'Source code is public',
  'backup.sql public': 'Site backup is public',
  'Duplicator 1.3.26, KEV': 'Another old plugin',
  'login names listed': 'Login names are listed',
  'no CSP': 'Any script can run',
  'DMARC p=none': 'Fake email gets through',
  'SPF ?all': 'Email senders not checked',
  'nosniff': 'Files can be misread',
  informational: 'Small note',
};

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 p;
layout(location=1) in vec4 ne;
layout(location=2) in vec4 a0; // centre, seal order
layout(location=3) in vec4 a1; // normal, turn
layout(location=4) in vec4 a2; // size x, size y, type, seed
uniform vec2 uRes; uniform vec3 uPose; uniform mat3 uRot;
uniform float uTime, uExplode, uSeal, uUnder, uWall, uIris;
uniform vec3 uTouch; uniform vec4 uLine;
out vec3 vN; out vec2 vP; out float vE; out float vG;
flat out vec3 vI;
vec3 project(vec3 v){ v = uRot * v; float w = max(1. - v.z / ${DEPTH.toFixed(1)}, .2); return vec3(uPose.xy + vec2(v.x, -v.y) * uPose.z / w, w); }
void main(){
  vec3 c = a0.xyz, N = a1.xyz; float type = a2.z, seed = a2.w, k, g = 0., lift = 0., thick = .05;
  vec2 size = a2.xy; vec2 tilt = vec2(0.);
  if (uWall > .5) {
    // the shutter: ring by ring from the outside in, each plate turning shut
    k = clamp(uIris * 8.2 - a0.w - seed * .7, 0., 1.);
    float o = 1. - k; o = o * o;
    c.xy *= 1. + o * .5; lift = o * 1.1; tilt = vec2(seed - .5, .5 - fract(seed * 7.)) * o * 7.; size *= 1. - o; thick = .03;
  } else {
    k = clamp((uSeal - a0.w * .78) / .2, 0., 1.);
    float open = 1. - k, bump = sin(k * 3.14159);
    float ex = uExplode * open;
    g = exp(-dot(c.xy - uTouch.xy, c.xy - uTouch.xy) / .075) * uTouch.z;
    float sy = project(c).y;
    float near = exp(-pow((sy - uLine.x) / 60., 2.)) * uLine.w;
    lift = ex * (.18 + .75 * seed) + bump * .34 + g * .26 + near * .2 + sin(uTime * .9 + seed * 40.) * .006;
    if (type > .5) lift += open * (g * .16 + ex * .12);
    tilt = (c.xy - uTouch.xy) * g * 1.7 + vec2(seed - .5, fract(seed * 9.) - .5) * (ex * 1.5 + bump * .7);
    c.xy *= 1. + ex * .42;
    if (uUnder > .5) { lift = -.075; tilt = vec2(0.); c = a0.xyz * .985; size *= .99; thick = .02; }
  }
  vec3 T = vec3(cos(a1.w), sin(a1.w), 0.); T = normalize(T - N * dot(T, N)); vec3 B = cross(N, T);
  vec3 M = normalize(N + vec3(tilt, 0.));
  T = normalize(T - M * dot(T, M)); B = cross(M, T);
  vec3 v = c + N * lift + T * p.x * size.x + B * p.y * size.y + M * p.z * thick;
  vec3 n = normalize(T * ne.x / size.x * .1 + B * ne.y / size.y * .1 + M * ne.z);
  vec3 s = project(v);
  gl_Position = vec4((s.xy / uRes * 2. - 1.) * vec2(1., -1.) * s.z, -(uRot * v).z * .16 * s.z, s.z);
  vN = uRot * n; vP = p.xy; vE = ne.w; vG = g; vI = vec3(type, k, seed);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec3 vN; in vec2 vP; in float vE; in float vG; flat in vec3 vI;
uniform vec2 uRes; uniform vec4 uLine; uniform vec4 uBg; uniform vec2 uLight;
uniform float uDpr, uUnder, uWall, uTime, uGlow;
out vec4 o;
const vec3 BLUE = vec3(.1216, .2314, 1.), LIT = vec3(.4392, .5137, 1.), NIGHT = vec3(.0392);
float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
vec3 lacquer(vec3 N){
  vec3 R = reflect(vec3(0., 0., -1.), N), L = normalize(vec3(uLight, .62));
  float s = dot(R, L);
  // a studio: one hard window, a long strip, a soft ceiling
  float window = smoothstep(.9, .925, s) * .95 + pow(max(s, 0.), 9.) * .16;
  float strip = smoothstep(.07, .04, abs(R.x - uLight.x * .4 + .42)) * smoothstep(-.35, .25, R.y) * .34;
  float ceiling = smoothstep(.2, 1., R.y) * .1;
  float rim = pow(1. - max(N.z, 0.), 2.6) * .42;
  return vec3(.03 + window + strip + ceiling + rim);
}
void main(){
  vec3 N = normalize(vN);
  float y = uRes.y - gl_FragCoord.y / uDpr, type = vI.x, k = vI.y;
  bool above = y < uLine.x;
  float xr = (above ? uLine.y : uLine.z) * (1. - k), bg = above ? uBg.x : uBg.y;
  float line = smoothstep(1. - fwidth(vE) * 1.6, 1. - fwidth(vE) * .4, vE) + smoothstep(.02, .0, abs(vE - .86)) * .25;
  if (uWall > .5) { vec3 c = lacquer(N); o = vec4(min(c * .42, vec3(.3)), 1.); return; }
  if (uUnder > .5) {
    vec3 c = BLUE * (.5 + .55 * max(N.z, 0.)) * uGlow;
    c = mix(c, BLUE * .2, xr); c = mix(c, vec3(.03), k);
    o = vec4(c, 1.); return;
  }
  vec3 shell = lacquer(N) + BLUE * vG * (1. - N.z) * .9;
  bool found = type > .5, handoff = type > 2.5;
  float lit = found ? smoothstep(.12, .5, vG) * (1. - k) : 0.;
  vec3 hot = mix(BLUE, LIT, (.5 + .5 * sin(uTime * 2.4 + vI.z * 30.)) * .35) * (.72 + .34 * max(N.z, 0.)) + smoothstep(.9, .97, dot(reflect(vec3(0., 0., -1.), N), normalize(vec3(uLight, .62)))) * .35;
  shell = mix(shell, hot, lit);
  vec3 ray = found ? hot + line * .3 : mix(NIGHT * 1.5 + max(0., 1. - N.z) * .06, vec3(.95), line * .5);
  if (handoff && uBg.z > .5) {
    // left open on purpose: an outline, in either light
    float dash = step(.45, fract(atan(vP.y, vP.x) * 2.86));
    ray = mix(vec3(bg > .5 ? 1. : .06), BLUE, smoothstep(.8, .84, vE) * step(vE, .995) * dash);
  }
  vec3 c = mix(shell, ray, xr);
  if (uBg.w > .5 && above && found && !handoff) {
    float d = min(seg(vP, vec2(-.34, .02), vec2(-.08, -.24)), seg(vP, vec2(-.08, -.24), vec2(.36, .28)));
    c = mix(min(c, vec3(.16)), vec3(1.), smoothstep(.085, .06, d) * step(.5, N.z));
  }
  c += LIT * exp(-abs(y - uLine.x) / 9.) * uLine.w * .8;
  o = vec4(c, 1.);
}`;

/*
  The bots: streaks that dive at the weak plates. While the shell is open they go in; once it is sealed they bounce.
  Nothing is stored per streak: its number and the time give its place, so the whole swarm is one draw call.
*/
const SWARM = 460, AIMS = 18;
const SWARM_VERT = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform vec3 uPose; uniform mat3 uRot; uniform vec3 uAim[${AIMS}];
uniform float uTime, uSeal, uAmount, uBurst;
out float vA; out float vX;
float h(float n){ return fract(sin(n * 12.9898 + 4.1) * 43758.5453); }
vec3 project(vec3 v){ v = uRot * v; float w = max(1. - v.z / ${DEPTH.toFixed(1)}, .2); return vec3(uPose.xy + vec2(v.x, -v.y) * uPose.z / w, w); }
vec3 path(float id, vec3 goal, float t){
  float a = h(id) * 6.28318, r = 2.3 + 1.6 * h(id + 31.);
  vec3 from = vec3(cos(a) * r, sin(a) * r, mix(-.2, 1.9, h(id + 57.))), dir = normalize(goal - from);
  vec3 side = normalize(cross(dir, vec3(0., 0., 1.)));
  float u = min(t / .74, 1.), v = max(t - .74, 0.) / .26;
  vec3 p = mix(from, goal, u * u * (1.5 - .5 * u)) + side * sin(u * 3.14159) * (h(id + 83.) - .5) * 1.7 + vec3(0., 0., sin(u * 3.14159) * .3);
  vec3 n = normalize(goal * vec3(1., .7, 3.));
  vec3 in_ = goal * (1. - v * .7), out_ = goal + reflect(dir, n) * v * 1.5;
  p = v > 0. ? mix(in_, out_, step(.5, uSeal)) : p;
  return p * (1. + uBurst * (.5 + h(id + 11.)));
}
void main(){
  float id = float(gl_VertexID / 6); int c = gl_VertexID % 6;
  float end = (c == 1 || c == 2 || c == 4) ? 1. : 0., side = (c == 2 || c == 4 || c == 5) ? 1. : -1.;
  vec3 goal = uAim[int(mod(id, ${AIMS}.))] + (vec3(h(id + 5.), h(id + 7.), .5) - .5) * .1;
  float t = fract(uTime * (.09 + .1 * h(id + 3.)) + h(id + 19.));
  vec3 p1 = path(id, goal, t), p0 = path(id, goal, max(0., t - .03 - .035 * h(id + 23.)));
  vec3 s1 = project(p1), s0 = project(p0), s = mix(s0, s1, end);
  vec2 d = s1.xy - s0.xy; d = length(d) > .01 ? normalize(d) : vec2(1., 0.);
  s.xy += vec2(-d.y, d.x) * side * (.8 + 1.5 * h(id + 41.)) / s.z * mix(.35, 1., end);
  float z = -(uRot * mix(p0, p1, end)).z * .16;
  gl_Position = id < uAmount * ${SWARM}. ? vec4((s.xy / uRes * 2. - 1.) * vec2(1., -1.) * s.z, z * s.z, s.z) : vec4(2., 2., 2., 1.);
  vX = end; vA = smoothstep(0., .12, t) * (1. - smoothstep(.8, 1., t));
}`;
const SWARM_FRAG = `#version 300 es
precision highp float;
in float vA; in float vX;
uniform vec2 uRes; uniform vec4 uLine; uniform vec4 uBg; uniform float uDpr;
out vec4 o;
void main(){
  float y = uRes.y - gl_FragCoord.y / uDpr, bg = y < uLine.x ? uBg.x : uBg.y;
  float a = vA * vX * vX;
  o = vec4(mix(vec3(.5, .57, 1.), vec3(.1216, .2314, 1.), bg) * a, a);
}`;

/** A bevelled prism: position, normal, and how far out from the centre (0 to 1) for the outline. */
function prism(corners: [number, number][]): Float32Array {
  const out: number[] = [];
  const n = corners.length, inner = 0.86;
  const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number, e: number) => out.push(x, y, z, nx, ny, nz, e);
  for (let i = 0; i < n; i += 1) {
    const [ax, ay] = corners[i], [bx, by] = corners[(i + 1) % n];
    const l = Math.hypot(ax + bx, ay + by), mx = (ax + bx) / l, my = (ay + by) / l;
    const c = 0.2; // the top is slightly domed, so light slides across it
    push(0, 0, 1.12, 0, 0, 1, 0); push(ax * inner, ay * inner, 1, ax * c, ay * c, 1, inner); push(bx * inner, by * inner, 1, bx * c, by * c, 1, inner);
    const quad = (r0: number, z0: number, r1: number, z1: number, nr: number, nz: number, e0: number, e1: number) => {
      const v = [[ax * r0, ay * r0, z0, e0], [ax * r1, ay * r1, z1, e1], [bx * r1, by * r1, z1, e1], [ax * r0, ay * r0, z0, e0], [bx * r1, by * r1, z1, e1], [bx * r0, by * r0, z0, e0]];
      v.forEach(([x, y, z, e]) => push(x, y, z, mx * nr, my * nr, nz, e));
    };
    quad(inner, 1, 1, 0.3, 0.75, 0.66, inner, 1);
    quad(1, 0.3, 1, -1, 1, 0, 1, 1);
  }
  return new Float32Array(out);
}

type Instance = number[]; // a0, a1, a2: twelve numbers

function build(): { hexes: Instance[]; ring: Instance[]; plates: Plate[] } {
  const b = 1.2, s = 0.122, hw = Math.sqrt(3) * s, rh = 1.5 * s, ri = 0.84;
  const rand = rng(11);
  const dome = (x: number, y: number) => {
    const z = DOME * Math.sqrt(Math.max(0.02, 1 - x * x - (y / b) ** 2));
    const n = [x, y / (b * b), z / (DOME * DOME)], l = Math.hypot(...n);
    return { z, n: n.map(v => v / l) };
  };
  interface Raw { x: number; y: number; z: number; n: number[]; turn: number; sx: number; sy: number; ring: boolean; type: number; label: string; score: number }
  const all: Raw[] = [];
  for (let r = -8; r <= 8; r += 1) for (let c = -6; c <= 6; c += 1) {
    const x = c * hw + (Math.abs(r) % 2 ? hw / 2 : 0), y = r * rh;
    if (Math.hypot(x / ri, y / (ri * b)) > 0.985) continue;
    const d = dome(x, y);
    all.push({ x, y, z: d.z, n: d.n, turn: 0, sx: s * 0.965, sy: s * 0.965, ring: false, type: 0, label: '', score: 0 });
  }
  const N = 26;
  for (let i = 0; i < N; i += 1) {
    const t = ((i + 0.5) / N) * Math.PI * 2, x = 0.93 * Math.cos(t), y = 0.93 * b * Math.sin(t);
    const nx = Math.cos(t), ny = Math.sin(t) / b, turn = Math.atan2(ny, nx) - Math.PI / 2;
    const l = Math.hypot(nx * 0.86, ny * 0.86, 0.62);
    all.push({ x, y, z: 0.12, n: [nx * 0.86 / l, ny * 0.86 / l, 0.62 / l], turn, sx: (Math.PI / N) * Math.hypot(1.0 * Math.sin(t), 1.0 * b * Math.cos(t)) * 0.985, sy: 0.16, ring: true, type: 0, label: '', score: 0 });
  }
  for (const c of CRITICAL) {
    const p = all.filter(q => !q.ring && !q.type).sort((p, q) => Math.hypot(p.x - c.at[0], p.y - c.at[1]) - Math.hypot(q.x - c.at[0], q.y - c.at[1]))[0];
    Object.assign(p, { type: 2, label: c.label, score: c.score });
  }
  const pool = all.filter(p => !p.type && (p.ring ? rand() < 0.3 : true));
  for (let i = 0; i < 20; i += 1) {
    const p = pool.splice(Math.floor(rand() * pool.length), 1)[0], o = OTHERS[i];
    Object.assign(p, { type: o?.[2] ? 3 : 1, label: o?.[1] ?? 'informational', score: o?.[0] ?? 0 });
  }
  // sealing runs out from the spine; a hand-off never seals
  const order = [...all].sort((p, q) => Math.abs(p.x) + (p.ring ? 0.3 : 0) + Math.abs(p.y) * 0.12 - (Math.abs(q.x) + (q.ring ? 0.3 : 0) + Math.abs(q.y) * 0.12));
  const pack = (p: Raw): Instance => [p.x, p.y, p.z, p.type === 3 ? 9 : order.indexOf(p) / (order.length - 1), p.n[0], p.n[1], p.n[2], p.turn, p.sx, p.sy, p.type, rand()];
  return {
    hexes: all.filter(p => !p.ring).map(pack), ring: all.filter(p => p.ring).map(pack),
    plates: all.filter(p => p.type).map(p => ({ x: p.x, y: p.y, z: p.z, label: p.label, score: p.score, type: p.type })),
  };
}

/** Flat plates in rings around the centre, enough to cover any screen: ring 7 is the outermost, and shuts first. */
function shutter(): Instance[] {
  const rand = rng(4), out: Instance[] = [], s = 0.155, hw = Math.sqrt(3) * s;
  for (let q = -7; q <= 7; q += 1) for (let r = -7; r <= 7; r += 1) {
    const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
    if (ring > 7) continue;
    const bend = (rand() - 0.5) * 0.12, lean = (rand() - 0.5) * 0.12, l = Math.hypot(bend, lean, 1);
    out.push([hw * (q + r / 2), 1.5 * s * r, 0, 7 - ring, bend / l, lean / l, 1 / l, 0, s * 0.985, s * 0.985, 0, rand()]);
  }
  return out;
}
/** Screen pixels per shell unit at which the shutter's rings reach the corners. */
export const shutterUnit = (w: number, h: number): number => (Math.hypot(w, h) / 2) / 1.52;

export class ShellGL {
  readonly plates: Plate[];
  w = 0; h = 0; dpr = 1;
  private gl: WebGL2RenderingContext;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private sets: Record<'hexes' | 'ring' | 'wall', { vao: WebGLVertexArrayObject; verts: number; count: number }>;
  private rot = new Float32Array(9);
  private prog: WebGLProgram;
  private linked = false;
  private swarm: { prog: WebGLProgram; vao: WebGLVertexArrayObject; u: Record<string, WebGLUniformLocation | null>; ok: boolean };
  private parallel: { COMPLETION_STATUS_KHR: number } | null;

  static create(canvas: HTMLCanvasElement): ShellGL | null {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance', stencil: false });
    if (!gl) return null;
    try { return new ShellGL(gl); } catch (e) { console.warn('Shell not drawn:', e); return null; }
  }

  private constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    // the driver compiles on its own thread where it can; ready() asks without waiting
    this.parallel = gl.getExtension('KHR_parallel_shader_compile');
    const program = (vert: string, frag: string) => {
      const prog = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
        const sh = gl.createShader(type);
        if (!sh) throw new Error('no shader');
        gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh);
      }
      gl.linkProgram(prog);
      return prog;
    };
    this.prog = program(VERT, FRAG);
    this.swarm = { prog: program(SWARM_VERT, SWARM_FRAG), vao: gl.createVertexArray(), u: {}, ok: false };
    const hex = prism(Array.from({ length: 6 }, (_, k) => { const t = (Math.PI / 3) * k + Math.PI / 6; return [Math.cos(t), Math.sin(t)] as [number, number]; }));
    const slab = prism([[-0.9, -1], [0.9, -1], [1, 1], [-1, 1]]);
    const shell = build();
    this.plates = shell.plates;
    this.sets = { hexes: this.load(hex, shell.hexes), ring: this.load(slab, shell.ring), wall: this.load(hex, shutter()) };
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
  }

  /** True once the shaders are compiled and the first frame can be drawn. */
  ready(): boolean {
    if (this.linked) return true;
    const { gl, prog } = this;
    if (gl.isContextLost() || (this.parallel && [prog, this.swarm.prog].some(p => !gl.getProgramParameter(p, this.parallel!.COMPLETION_STATUS_KHR)))) return false;
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('Shell not drawn:', gl.getProgramInfoLog(prog)); return false; }
    const { swarm } = this;
    swarm.ok = !!gl.getProgramParameter(swarm.prog, gl.LINK_STATUS);
    if (swarm.ok) {
      gl.useProgram(swarm.prog);
      for (const n of ['uRes', 'uPose', 'uRot', 'uTime', 'uSeal', 'uAmount', 'uBurst', 'uLine', 'uBg', 'uDpr']) swarm.u[n] = gl.getUniformLocation(swarm.prog, n);
      // the worst findings draw the most bots
      const weak = [...this.plates].sort((a, b) => b.score - a.score);
      gl.uniform3fv(gl.getUniformLocation(swarm.prog, 'uAim'), new Float32Array(Array.from({ length: AIMS }, (_, i) => weak[i % 12]).flatMap(p => [p.x, p.y, p.z + 0.04])));
    } else console.warn('Swarm not drawn:', gl.getProgramInfoLog(swarm.prog));
    gl.useProgram(prog);
    for (const n of ['uRes', 'uPose', 'uRot', 'uTime', 'uExplode', 'uSeal', 'uUnder', 'uWall', 'uIris', 'uTouch', 'uLine', 'uBg', 'uLight', 'uDpr', 'uGlow']) this.u[n] = gl.getUniformLocation(prog, n);
    this.linked = true;
    return true;
  }

  private load(mesh: Float32Array, list: Instance[]) {
    const gl = this.gl, vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list.flat()), gl.STATIC_DRAW);
    for (let i = 0; i < 3; i += 1) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(2 + i, 1); }
    return { vao, verts: mesh.length / 7, count: list.length };
  }

  resize(w: number, h: number, dpr: number): void {
    this.w = w; this.h = h; this.dpr = dpr;
    const c = this.gl.canvas as HTMLCanvasElement;
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    this.gl.viewport(0, 0, W, H);
  }

  /** Sets the turn that project() and pick() work from. */
  setPose(p: Pose): void {
    const cx = Math.cos(p.rx), sx = Math.sin(p.rx), cy = Math.cos(p.ry), sy = Math.sin(p.ry), cz = Math.cos(p.rz), sz = Math.sin(p.rz);
    // Rx * Ry * Rz, column major
    this.rot.set([cy * cz, sx * sy * cz + cx * sz, -cx * sy * cz + sx * sz, -cy * sz, -sx * sy * sz + cx * cz, cx * sy * sz + sx * cz, sy, -sx * cy, cx * cy]);
  }

  /** Where a point of the shell lands on the screen, by the last pose set. */
  project(p: Pose, x: number, y: number, z: number): [number, number, number] {
    const m = this.rot;
    const X = m[0] * x + m[3] * y + m[6] * z, Y = m[1] * x + m[4] * y + m[7] * z, Z = m[2] * x + m[5] * y + m[8] * z;
    const w = 1 - Z / DEPTH;
    return [p.x + (X * p.unit) / w, p.y - (Y * p.unit) / w, Z];
  }

  /** The point of the dome under a screen position: a few steps of projecting and correcting. */
  pick(p: Pose, sx: number, sy: number): [number, number] {
    let x = 0, y = 0;
    for (let i = 0; i < 14; i += 1) {
      const r = Math.min(0.98, x * x + (y / 1.2) ** 2);
      const [px, py] = this.project(p, x, y, DOME * Math.sqrt(1 - r));
      x += ((sx - px) / p.unit) * 0.6; y -= ((sy - py) / p.unit) * 0.6;
      const k = Math.hypot(x, y / 1.2);
      if (k > 1.3) { x *= 1.3 / k; y *= 1.3 / k; }
    }
    return [x, y];
  }

  draw(time: number, p: Pose, look: Look, touch: Touch, light: [number, number], iris: number | null, bots = 0, burst = 0): void {
    const { gl, u, swarm } = this;
    gl.useProgram(this.prog);
    this.setPose(p);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(u.uRes, this.w, this.h);
    gl.uniform1f(u.uDpr, this.dpr);
    gl.uniform3f(u.uPose, p.x, p.y, p.unit);
    gl.uniformMatrix3fv(u.uRot, false, this.rot);
    gl.uniform1f(u.uTime, time);
    gl.uniform1f(u.uExplode, p.explode);
    gl.uniform1f(u.uSeal, p.seal);
    gl.uniform1f(u.uGlow, p.glow);
    gl.uniform3f(u.uTouch, touch.x, touch.y, touch.on);
    gl.uniform4f(u.uLine, look.line, look.xAbove, look.xBelow, look.lineOn);
    gl.uniform4f(u.uBg, look.bgAbove, look.bgBelow, p.seal > 0.01 ? 1 : 0, look.tick);
    gl.uniform2f(u.uLight, light[0], light[1]);
    gl.uniform1f(u.uWall, iris === null ? 0 : 1);
    gl.uniform1f(u.uIris, clamp(iris ?? 0));
    const pass = (name: 'hexes' | 'ring' | 'wall', under: number) => {
      const s = this.sets[name];
      gl.uniform1f(u.uUnder, under);
      gl.bindVertexArray(s.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, s.verts, s.count);
    };
    if (iris !== null) { pass('wall', 0); return; }
    pass('hexes', 0); pass('ring', 0); pass('hexes', 1); pass('ring', 1);
    if (bots <= 0 || !swarm.ok) return;
    const s = swarm.u;
    gl.useProgram(swarm.prog);
    gl.uniform2f(s.uRes, this.w, this.h); gl.uniform1f(s.uDpr, this.dpr);
    gl.uniform3f(s.uPose, p.x, p.y, p.unit); gl.uniformMatrix3fv(s.uRot, false, this.rot);
    gl.uniform1f(s.uTime, time); gl.uniform1f(s.uSeal, p.seal); gl.uniform1f(s.uAmount, bots); gl.uniform1f(s.uBurst, burst);
    gl.uniform4f(s.uLine, look.line, 0, 0, 0); gl.uniform4f(s.uBg, look.bgAbove, look.bgBelow, 0, 0);
    gl.bindVertexArray(swarm.vao);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, SWARM * 6);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
}
