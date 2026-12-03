// Foco — a film spotlight for a performer (Beltrán, 03-12-2026; refs: a soft white follow-spot on black, B&W film, hard glitch cuts).
// A large soft spot opens on the walls and reveals a room behind them (the Ressonància square, baked, in black and white). It wanders by
// itself, turns round the room like a lighthouse at a constant speed (so a dancer can follow it), or follows a hand (touch: it opens
// there; drag: it follows; let go: it stays `hold` s and closes). Film: grain, flicker, dust, gate weave; now and then a glitch
// (a negative frame, a torn band, a hard threshold, a mirrored image, a gate slip, an echo of the spot).
// WebGL2, one full-strip pass, no simulation. Seamless round the room (circular x). Hands by stroke.
import { connectExperience } from '/experiences/runtime.js';

const vt = await connectExperience();
const canvas = document.getElementById('c');
canvas.width = vt.size.width; canvas.height = vt.size.height;
const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: new URLSearchParams(location.search).has('preserve') });   // (?preserve: the lab's 3D view reads the canvas)
if (!gl) { document.body.textContent = 'WebGL2 is not available on this machine.'; throw new Error('WebGL2 is not available'); }

const P = Object.assign({ mode: 'mixed', size: 2.6, height: 1.4, softness: 0.22, brightness: 1, reveal: 'mix', revealK: 0.8, turnTime: 30, direction: 'right', beam: 'spot', every: 7, lighthouseShare: 0.25, hold: 2.5, grain: 0.6, flicker: 0.5, glitch: 0.4, tone: 'silver', flash: 0.6, flashEvery: 22, react: 0.7, strobe: 0.5, whiteHits: true, warp: 0.5, blink: 0.6 }, vt.params);
vt.on('params', (p) => Object.assign(P, p));
const SW = vt.size.width, SH = vt.size.height;
const PPM = vt.walls.reduce((a, w) => a + w.pxPerM, 0) / vt.walls.length;          // render px per metre (the walls differ by ~1 %)
const wallOf = (x) => vt.walls.find((w) => x >= w.rect.x && x < w.rect.x + w.rect.w) || vt.walls[0];
const yPx = (x, m) => { const w = wallOf(x); return w.rect.y + w.rect.h - m * w.pxPerM; };   // metres from the floor → px from the top
const wrapX = (x) => ((x % SW) + SW) % SW;
let seed = 1234567; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const R = (a, b) => a + (b - a) * rnd();

// ------------------------------------------------------------------------------------------------ shaders
const HEAD = '#version 300 es\nprecision highp float;\n';
const VS = HEAD + 'void main(){ vec2 p = vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2)); gl_Position = vec4(p*2.0-1.0, 0.0, 1.0); }';
const NS = 10;
const FS = HEAD + `
uniform vec2 uRes; uniform float uTime, uSeed, uGrain, uFlick, uBright, uRevealK, uSoft;
uniform vec4 uS[${NS}];   // x px, y px (from top), radius px, alpha
uniform vec4 uQ[${NS}];   // layer (0 plaza, 1 night, 2 mosaic, -1 light), beam (0 round, 1 tall), mirror, glow
uniform sampler2D uL0, uL1, uL2;
uniform vec4 uG;          // glitch: invert, tear, threshold, slip (each 0..1)
uniform vec2 uWeave; uniform vec3 uTone;
uniform vec4 uF;          // whole-room events: flash level, burn radius px (<0 none), leak x px, leak level
uniform vec2 uFB;         // the burn's centre (px)
uniform vec4 uA;          // the music: warp (px), strobe (multiplier), grain boost, spot pulse
out vec4 o;
float h1(float n){ return fract(sin(n) * 43758.5453); }
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
float layerAt(float L, vec2 uv){ return L < 0.5 ? texture(uL0, uv).r : L < 1.5 ? texture(uL1, uv).r * 1.8 : texture(uL2, uv).r; }
void main(){
  vec2 fc = gl_FragCoord.xy; fc.y = uRes.y - fc.y;       // px from the top, like the hands
  // a torn band: a horizontal strip slides sideways for a moment
  float band = step(0.5, uG.y) * step(abs(fc.y - uRes.y * h1(uSeed * 3.1)), uRes.y * 0.07);
  fc.x += band * uRes.y * 0.25 * (h1(uSeed * 7.7) - 0.5) + uWeave.x;
  fc.y += uWeave.y + uG.w * uRes.y * 0.12;               // gate weave, and a slip
  fc.x += uA.x * sin(fc.y / (uRes.y * 0.07) + uTime * 9.0) + uA.x * 0.5 * sin(fc.y / (uRes.y * 0.021) - uTime * 23.0);   // the bass bends the picture
  fc.y += uA.x * 0.25 * sin(fc.x / (uRes.y * 0.15) + uTime * 6.0);
  vec2 uv = vec2(fract(fc.x / uRes.x), clamp(fc.y / uRes.y, 0.0, 1.0));
  float light = 0.0, img = 0.0, wsum = 0.0;
  for (int i = 0; i < ${NS}; i++) {
    vec4 s = uS[i]; if (s.w <= 0.001) continue;
    vec4 q = uQ[i];
    float dx = fc.x - s.x; dx -= uRes.x * floor(dx / uRes.x + 0.5);   // round the room
    float dy = fc.y - s.y;
    vec2 d = vec2(dx, dy) / (vec2(s.z, s.z * mix(1.0, 3.2, q.y)) * (1.0 + uA.w));      // a tall beam: stretched up and down
    float r = length(d);
    float edge = 1.0 - smoothstep(1.0 - uSoft, 1.0 + uSoft * 0.35, r);  // the disc, soft at the rim
    float hot = 1.0 + 0.18 * (1.0 - r * r) * edge;                     // a hotter centre
    float halo = exp(-max(r - 1.0, 0.0) * 5.0) * 0.06 * q.w;           // a little light spilling past the rim
    float k = (edge * hot + halo) * s.w;
    light += k;
    if (q.x > -0.5) {
      vec2 lu = uv; if (q.z > 0.5) lu.y = 1.0 - lu.y;                   // the mirrored image (a glitch)
      img += layerAt(q.x, lu) * k; wsum += k;
    } else { wsum += k; img += k; }
  }
  float im = wsum > 1e-4 ? img / wsum : 0.0;
  // inside the light: the room behind (lifted, so the light still reads as light), outside: nothing but the faintest room
  float lit = light * mix(1.0, 0.1 + 1.55 * pow(im, 1.25), uRevealK) * uBright;   // high-contrast print: the room's darks stay dark
  float room0 = texture(uL0, uv).r;
  float base = 0.004 + 0.008 * room0;
  float v = base + lit;
  // WHOLE ROOM (26-12-03, Beltrán: «que de repente se ilumine toda la sala con glitch y granos de film»)
  // 1) the flash: the whole room overexposed for a moment (the square seen entire), strobing like a burnt reel
  v += uF.x * (0.3 + 1.6 * pow(room0, 1.1)) * uBright;
  // 2) a light leak: a soft band of warm light sweeping the room
  float lx = fc.x - uF.z; lx -= uRes.x * floor(lx / uRes.x + 0.5);
  float leak = uF.w * exp(-lx * lx / (2.0 * pow(uRes.y * 0.9, 2.0))) * (0.6 + 0.4 * vn(vec2(fc.x / uRes.y * 2.0, fc.y / uRes.y * 3.0 + uTime * 0.7)));
  v += leak * 0.9;
  // 3) the film burns: a hole opens with a ragged white-hot edge
  vec3 burnCol = vec3(0.0);
  if (uF.y > 0.0) {
    float bx = fc.x - uFB.x; bx -= uRes.x * floor(bx / uRes.x + 0.5);
    float bd = length(vec2(bx, fc.y - uFB.y));
    float n = vn(fc / (uRes.y * 0.12) + uTime * 0.6) * 0.65 + vn(fc / (uRes.y * 0.035) - uTime) * 0.35;
    float e = uF.y * (0.75 + 0.5 * n);
    float hole = 1.0 - smoothstep(e - uRes.y * 0.02, e, bd);
    float rim = exp(-pow((bd - e) / (uRes.y * 0.035), 2.0));
    v = mix(v, 1.35, hole);
    burnCol = vec3(1.0, 0.55, 0.18) * rim * 1.2 + vec3(1.0, 0.85, 0.6) * rim * rim * 0.6;
  }
  // film
  float t = floor(uTime * 24.0);
  float g = (fract(sin(dot(fc, vec2(12.9898, 78.233)) + t * 1.618) * 43758.5453) - 0.5) * 0.18 * uGrain * (1.0 + uA.z) * (0.3 + 0.7 * min(v, 1.0));
  v += g;
  vec2 dc = floor(fc / 4.0); float dr = fract(sin(dot(dc, vec2(12.9898, 78.233)) + t * 0.6180339) * 43758.5453);
  float dust = step(1.0 - 0.00025 * uFlick, dr) * 0.6 * uFlick;
  float scratch = step(0.9985, h1(floor(fc.x / 2.0) + t * 0.01 * 0.0 + floor(uTime * 3.0) * 17.0)) * 0.25 * uFlick * step(0.6, h1(t * 1.7));
  v = v + dust * (0.4 + v) + scratch * (0.2 + v);
  v *= 1.0 + (h1(t) - 0.5) * 0.12 * uFlick;
  v = mix(v, step(0.42, v) * 1.1, uG.z);                  // a hard threshold
  v *= uA.y;
  v = clamp(v, 0.0, 1.4);
  v = mix(v, 1.0 - min(v, 1.0), uG.x);                    // a negative frame
  vec3 col = v * uTone + burnCol * (1.0 - uG.x) + vec3(0.12, 0.05, -0.04) * leak;
  col = col / (1.0 + col * 0.15);
  o = vec4(pow(max(col, 0.0), vec3(1.0 / 1.05)), 1.0);
}`;
function program(vs, fs) {
  const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const full = gl.getActiveUniform(p, i).name; u[full.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, full); }
  return { p, u };
}
const prog = program(VS, FS), vao = gl.createVertexArray();
function texture(url, unit) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([0]));
  const img = new Image(); img.onload = () => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); };
  img.src = new URL(url, import.meta.url).href;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return t;
}
const LAYERS = vt.layers || ['./room-plaza.png', './room-night.png', './room-mosaic.png'];   // (the one-wall page passes its own crops)
const layers = LAYERS.map((u, i) => texture(u, i));

// ------------------------------------------------------------------------------------------------ the spots
// { x, y (px), r (px), a, want (0..1), kind: 'auto'|'hand'|'house', layer, beam, life, t, tx, ty (targets), vx }
const spots = [];
const LAYER = { plaza: 0, night: 1, mosaic: 2, light: -1 };
const pickLayer = () => P.reveal === 'mix' ? [0, 0, 1][Math.floor(rnd() * 3)] : (LAYER[P.reveal] ?? 0);
const radius = () => (P.size / 2) * PPM;
function open(kind, x, yM, extra = {}) {
  const s = { kind, x: wrapX(x), y: yPx(wrapX(x), yM), r: radius(), a: 0, want: 1, layer: pickLayer(), beam: 0, t: 0, life: 1e9, mirror: 0, glow: 1, iris: 0, ...extra };
  spots.push(s); if (spots.length > NS) spots.splice(spots.findIndex((o) => o.want === 0) >= 0 ? spots.findIndex((o) => o.want === 0) : 0, 1);
  return s;
}
// by itself: a spot opens somewhere (not where the last one was), stays, maybe drifts, and closes; now and then the lighthouse
let nextAuto = 1.5, lastX = 0, house = null, houseUntil = 0;
const handSpots = new Map();   // stroke → spot
let lastHand = -1e9, time = 0;

// glitches
const G = { invert: 0, tear: 0, thr: 0, slip: 0, until: 0, kind: '', next: 4, seed: 1 };
function glitchStep(dt) {
  if (P.glitch <= 0.001) { G.invert = G.tear = G.thr = G.slip = 0; return; }
  if (time >= G.until) { G.invert = G.tear = G.thr = G.slip = 0; G.kind = ''; for (const s of spots) if (s.mirrorG) { s.mirror = 0; s.mirrorG = false; } }
  if (time >= G.next) {
    const k = ['invert', 'tear', 'thr', 'slip', 'mirror', 'echo', 'cut'][Math.floor(rnd() * 7)];
    const dur = k === 'mirror' ? R(0.4, 0.9) : k === 'thr' ? R(0.1, 0.35) : R(0.05, 0.18);
    G.kind = k; G.until = time + dur; G.seed = rnd() * 1000; G.next = time + R(2.5, 9) / Math.max(0.1, P.glitch);
    if (k === 'invert') G.invert = 1; if (k === 'tear') G.tear = 1; if (k === 'thr') G.thr = 1; if (k === 'slip') G.slip = rnd() < 0.5 ? 1 : -1;
    const live = spots.filter((s) => s.a > 0.5);
    if (k === 'mirror') for (const s of live) { s.mirror = 1; s.mirrorG = true; }
    if (k === 'echo' && live.length) { const s = live[Math.floor(rnd() * live.length)]; open('echo', s.x + (rnd() < 0.5 ? -1 : 1) * s.r * R(1.3, 2.2), (SH - s.y) / PPM * 0 + P.height + R(-0.3, 0.3), { layer: s.layer, life: R(0.12, 0.3), iris: 1, a: 0.9 }); }
    if (k === 'cut' && live.length) { const s = live[Math.floor(rnd() * live.length)]; s.layer = (s.layer + 1 + Math.floor(rnd() * 2)) % 3; }   // a hard cut to another room
  }
}

// whole-room events (a flash, a light leak, the film burning): now and then, in every mode
const F = { kind: '', t0: 0, dur: 0, next: 9, flash: 0, burnR: -1, bx: 0, by: 0, leakX: 0, leakK: 0, v: 0 };
function roomStep(dt) {
  F.flash = 0; F.leakK = 0; F.burnR = -1;
  if (P.flash <= 0.001 && F.kind !== 'white') return;
  if (!F.kind && time >= F.next) {
    const r = rnd(); F.kind = F.force || (r < 0.45 ? 'flash' : r < 0.75 ? 'burn' : 'leak'); F.force = ''; F.t0 = time;
    F.dur = F.kind === 'flash' ? R(0.9, 2.6) : F.kind === 'burn' ? R(1.4, 2.4) : R(2.5, 4.5);
    F.bx = R(0, SW); F.by = SH * R(0.3, 0.7); F.leakX = R(0, SW); F.v = (rnd() < 0.5 ? -1 : 1) * SW * R(0.08, 0.16);
  }
  if (!F.kind) return;
  const u = (time - F.t0) / F.dur, k = P.flash;
  if (u >= 1) { if (F.kind !== 'white') F.next = time + P.flashEvery * R(0.5, 1.5); F.kind = ''; return; }
  if (F.kind === 'white') { F.flash = 2.2; }   // a hit: a white frame
  else if (F.kind === 'flash') {   // up at once, strobing on the film's frames, dying out
    const f = Math.floor(time * 24), on = ((Math.sin(f * 12.9898) * 43758.5453) % 1 + 1) % 1;
    F.flash = k * (u < 0.08 ? 1.2 : (1 - u) * (0.35 + 0.9 * (on > 0.45 ? 1 : 0.15)));
  } else if (F.kind === 'burn') {   // the hole grows fast, then the frame is gone (black) for a moment
    F.burnR = u < 0.8 ? SH * 1.4 * Math.pow(u / 0.8, 1.6) * (0.6 + 0.4 * k) : -1;
    if (u >= 0.8) F.flash = 0;
  } else {                    // a leak: a warm band crossing the room
    F.leakX = ((F.leakX + F.v * dt) % SW + SW) % SW; F.leakK = k * 0.9 * Math.sin(Math.PI * u);
  }
}

// the music (foco-sound): bands, level, onsets and hits over the channel 'foco'
const A = { low: 0, mid: 0, high: 0, rms: 0, slow: 0, at: -1e9, warp: 0, pulse: 0, grain: 0, strobeUntil: 0, dens: 0, onsets: [], lastWhite: -1e9, pk: { low: 1e-4, high: 1e-4 } };
try { const ch = new BroadcastChannel('foco'); ch.onmessage = (e) => { const m = e.data; if (m?.type !== 'audio') return; Object.assign(A, { low: m.low, mid: m.mid, high: m.high, rms: m.rms, slow: m.slow, at: time });
  if (m.onset) onAudioOnset(m); }; } catch { /* no channel */ }
function onAudioOnset(m) {
  const k = P.react; if (k <= 0) return;
  A.onsets.push(time); A.pulse = Math.max(A.pulse, 0.06 + 0.1 * k);
  if (m.hit && P.whiteHits && time - A.lastWhite > 2.5) { A.lastWhite = time; F.kind = 'white'; F.t0 = time; F.dur = 0.1 + 0.08 * rnd(); }        // a white frame on a hit (at most one in 2.5 s)
  else if (rnd() < 0.55 * k) {                                                                         // a short glitch on an onset
    const g = ['tear', 'slip', 'invert', 'tear', 'thr'][Math.floor(rnd() * 5)]; G.until = time + R(0.04, 0.1); G.seed = rnd() * 1000;
    G.invert = g === 'invert' ? 1 : 0; G.tear = g === 'tear' ? 1 : 0; G.thr = g === 'thr' ? 1 : 0; G.slip = g === 'slip' ? (rnd() < 0.5 ? 0.4 : -0.4) : 0;
  }
}
// the whole picture blinks too: two to five frames of black, now and then
const EYE = { next: 4, until: 0 };
function eyeStep() {
  if (P.blink <= 0) return 1;
  if (time >= EYE.next) { EYE.until = time + R(2, 5) / 24; EYE.next = time + R(3, 12) / P.blink; }
  return time < EYE.until ? 0.02 : 1;
}
function audioStep(dt) {
  const live = time - A.at < 0.5, k = P.react;
  A.onsets = A.onsets.filter((t) => time - t < 2);
  A.dens = A.onsets.length / 2;                                                                       // onsets per second
  const loud = live && A.rms > Math.max(0.05, A.slow * 1.15);
  if (live && P.strobe > 0 && A.rms > A.slow * 1.3 && A.dens >= 2.5) A.strobeUntil = time + 0.3;   // dense and loud: strobe
  const strobing = time < A.strobeUntil;
  const sf = Math.floor(time * (8 + 8 * P.strobe));
  A.strobeMul = strobing ? ((sf % 2) ? 1 : 0.05 + 0.3 * (1 - P.strobe)) : 1;
  for (const b of ['low', 'high']) A.pk[b] = Math.max(A[b], A.pk[b] * Math.exp(-dt / 8));   // each band against its own recent peak: the track's level does not matter
  const lowK = live ? Math.min(1, A.low / A.pk.low) : 0;
  A.warp += ((P.warp * k * Math.pow(lowK, 3) * SH * 0.025) - A.warp) * Math.min(1, dt * 14);
  A.grain += ((live ? 1.2 * Math.pow(A.high / A.pk.high, 2) * k : 0) - A.grain) * Math.min(1, dt * 8);
  A.pulse *= Math.exp(-dt * 7);
}

function step(dt) {
  time += dt;
  roomStep(dt);
  audioStep(dt);
  const mode = P.mode;
  const hands = mode === 'auto' || mode === 'lighthouse' ? [] : vt.hands();
  if (hands.length) lastHand = time;
  // ---- hands: a spot per stroke, opening at the hand, following it; on release it stays `hold` s and closes
  const seen = new Set();
  for (const h of hands) {
    seen.add(h.stroke);
    const w = vt.walls.find((q) => q.id === h.wallId) || wallOf(h.x);
    const hy = (w.rect.y + w.rect.h - h.y) / w.pxPerM;                         // m from the floor
    const yM = P.height + 0.35 * (Math.min(2.2, hy) - P.height);                 // the body's height, leaning a little to the hand
    let s = handSpots.get(h.stroke);
    if (!s) { s = open('hand', h.x, yM, { iris: 0 }); handSpots.set(h.stroke, s); }
    s.tx = h.x; s.ty = yPx(wrapX(h.x), yM); s.want = 1; s.lastSeen = time;
  }
  for (const [k, s] of handSpots) if (!seen.has(k)) { if (time - (s.lastSeen ?? time) > P.hold) { s.want = 0; handSpots.delete(k); } }
  // ---- the lighthouse: one spot round the room at a constant speed
  const autoOn = mode === 'auto' || (mode === 'mixed' && time - lastHand > 6);
  const wantHouse = mode === 'lighthouse' || (autoOn && time < houseUntil);
  if (wantHouse && !house) { house = open('house', mode === 'lighthouse' ? vt.walls[0].rect.x + vt.walls[0].rect.w / 2 : lastX, P.height, { layer: pickLayer() }); }
  if (house) {
    if (house.beamPick == null) house.beamPick = P.beam === 'mix' ? (rnd() < 0.5 ? 1 : 0) : P.beam === 'beam' ? 1 : 0;
    house.beam = house.beamPick;
    const v = (P.direction === 'left' ? -1 : 1) * SW / Math.max(4, P.turnTime);
    house.x = wrapX(house.x + v * dt); house.y = yPx(house.x, P.height); house.r = radius();
    if (!wantHouse) { house.want = 0; house = null; }
  }
  // ---- by itself: a new spot now and then (one or two at once), sometimes the lighthouse for a turn or two
  if (autoOn && !house) {
    nextAuto -= dt;
    if (nextAuto <= 0) {
      nextAuto = P.every * R(0.6, 1.4);
      if (rnd() < P.lighthouseShare) { houseUntil = time + P.turnTime * (rnd() < 0.6 ? 1 : 2); }
      else {
        let x = R(0, SW); for (let k = 0; k < 8 && Math.abs(((x - lastX + SW / 2) % SW + SW) % SW - SW / 2) < SW * 0.15; k++) x = R(0, SW);
        lastX = x;
        const s = open('auto', x, P.height + R(-0.25, 0.3), { life: P.every * R(0.6, 1.1), drift: R(-1, 1) * 0.12 * PPM });
        if (rnd() < 0.18) open('auto', x + SW / 2, P.height + R(-0.2, 0.2), { life: s.life * 0.7, layer: s.layer });   // across the room too
      }
    }
  } else if (!autoOn) for (const s of spots) if (s.kind === 'auto') s.want = 0;
  // ---- every spot: iris open/close (with a lamp's stutter), follow, drift, life
  for (const s of spots) {
    s.t += dt;
    if (s.kind === 'auto' || s.kind === 'echo') { if (s.t > s.life) s.want = 0; s.x = wrapX(s.x + (s.drift || 0) * dt); }
    if (s.tx != null) { let d = s.tx - s.x; d -= SW * Math.round(d / SW); s.x = wrapX(s.x + d * (1 - Math.exp(-dt * 9))); s.y += (s.ty - s.y) * (1 - Math.exp(-dt * 9)); }
    if (s.kind !== 'house') s.r += (radius() - s.r) * Math.min(1, dt * 3);
    const rate = s.want ? (s.kind === 'hand' ? 5 : 1.6) : (s.kind === 'echo' ? 12 : 1.4);
    s.iris += (s.want - s.iris) * (1 - Math.exp(-dt * rate));
    const stutter = s.want && s.t < 0.45 ? (rnd() < 0.35 * P.flicker ? 0.35 : 1) : 1;     // the lamp strikes
    // (03-12, Beltrán: «haz que pestañee») a failing lamp: now and then a burst of blinks, off for a frame or a few
    if (P.blink > 0 && s.want) {
      if (!s.blinkAt) s.blinkAt = time + R(1, 6) / P.blink;
      if (time >= s.blinkAt && !s.blinkTo) { s.blinkTo = time + R(0.25, 1.1); }
      if (s.blinkTo && time > s.blinkTo) { s.blinkTo = 0; s.blinkAt = time + R(1.5, 7) / P.blink; }
    }
    const blinkOff = s.blinkTo ? (rnd() < 0.45 ? 0.04 : rnd() < 0.5 ? 0.55 : 1) : 1;
    s.a = Math.min(1, s.iris * 1.15) * stutter * blinkOff;
  }
  for (let i = spots.length - 1; i >= 0; i--) if (!spots[i].want && spots[i].iris < 0.003) spots.splice(i, 1);
  glitchStep(dt);
}

const SA = new Float32Array(NS * 4), QA = new Float32Array(NS * 4);
const TONES = { silver: [1, 1, 1], warm: [1.04, 0.98, 0.88], cold: [0.92, 0.98, 1.06] };
vt.loop((dt) => {
  step(dt);
  SA.fill(0); QA.fill(0);
  spots.slice(-NS).forEach((s, i) => {
    const ir = 0.55 + 0.45 * Math.min(1, s.iris * 1.2);                     // the iris: the disc opens from smaller
    SA.set([s.x, s.y, s.r * ir, s.a], i * 4); QA.set([s.layer, s.beam || 0, s.mirror || 0, s.glow ?? 1], i * 4);
  });
  gl.viewport(0, 0, SW, SH); gl.useProgram(prog.p); gl.bindVertexArray(vao);
  const u = prog.u;
  gl.uniform2f(u.uRes, SW, SH); gl.uniform1f(u.uTime, time); gl.uniform1f(u.uSeed, G.seed);
  gl.uniform1f(u.uGrain, P.grain); gl.uniform1f(u.uFlick, P.flicker); gl.uniform1f(u.uBright, P.brightness); gl.uniform1f(u.uRevealK, P.reveal === 'light' ? 0 : P.revealK); gl.uniform1f(u.uSoft, P.softness);
  gl.uniform4fv(u.uS, SA); gl.uniform4fv(u.uQ, QA);
  gl.uniform4f(u.uG, G.invert, G.tear, G.thr, G.slip);
  gl.uniform4f(u.uF, F.flash, F.burnR, F.leakX, F.leakK); gl.uniform4f(u.uA, A.warp, (A.strobeMul ?? 1) * eyeStep(), A.grain, A.pulse); gl.uniform2f(u.uFB, F.bx, F.by);
  const wv = P.flicker * 1.5 * (SH / 912); gl.uniform2f(u.uWeave, Math.sin(time * 7.3) * wv * 0.6 + (rnd() - 0.5) * wv * 0.4, Math.sin(time * 5.1 + 1) * wv);
  gl.uniform3fv(u.uTone, TONES[P.tone] || TONES.silver);
  gl.uniform1i(u.uL0, 0); gl.uniform1i(u.uL1, 1); gl.uniform1i(u.uL2, 2);
  for (let i = 0; i < 3; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, layers[i]); }
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}, gl);
try { window.__foco = { spots, P, G, F, A, fire: (k) => { F.kind = ''; F.next = 0; F.force = k || ''; } }; } catch { /* no window */ }   // lab: __foco.fire('flash' | 'burn' | 'leak')
