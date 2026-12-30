const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const stats = { fills: 0, clips: 0, wallSegments: 0, texts: [] };

function stubCtx() {
  const grad = { addColorStop() {} };
  return new Proxy({}, {
    get(target, prop) {
      if (prop === 'createLinearGradient') return () => grad;
      if (!(prop in target)) {
        target[prop] = (...args) => {
          for (const arg of args) {
            if (typeof arg === 'number' && !Number.isFinite(arg)) {
              throw new Error('Coordonnée non finie dans ' + String(prop));
            }
          }
          if (prop === 'fill') stats.fills++;
          if (prop === 'fillText') stats.texts.push(String(args[0]));
        };
      }
      return target[prop];
    },
    set(target, prop, value) { target[prop] = value; return true; }
  });
}

const ctx2d = stubCtx();
const canvas = { getContext: () => ctx2d, style: {}, width: 0, height: 0 };
const sandbox = {
  console, stats,
  window: {
    innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
    addEventListener() {},
  },
};
vm.createContext(sandbox);
for (const f of ['track.js', 'physics.js', 'render.js']) {
  let code = fs.readFileSync(path.join(__dirname, '../js', f), 'utf8');
  if (f === 'render.js') {
    code = code
      .replace('function clipNear(points) {', 'function clipNear(points) { stats.clips++;')
      .replace('function drawTireWallSegment(A, B, side, index) {',
        'function drawTireWallSegment(A, B, side, index) { stats.wallSegments++;');
  }
  vm.runInContext(code, sandbox, { filename: f });
}

const Track = sandbox.Track, Physics = sandbox.Physics, Render = sandbox.Render;
const K = Physics.KART;
const track = Track.build();
const st = Physics.createState(track, 4, 0);
const timing = { lap: 1, time: 12.345, last: 68.2, best: 66.1, invalid: false, started: true };

let stuckTime = 0, recovering = 0;
function botCommand(dt) {
  const planarSpeed = Math.hypot(st.u, st.v);
  if ((st.wall || planarSpeed < 1) && recovering === 0) stuckTime += dt;
  else stuckTime = Math.max(0, stuckTime - dt * 0.5);
  if (stuckTime > 1.2) { recovering = 1.5; stuckTime = 0; }
  if (recovering > 0) {
    recovering -= dt;
    return { throttle: 0, brake: 0, reverse: 1, steer: 0 };
  }
  let kmax = 1e-6;
  const i0 = Math.floor(st.s / track.segment);
  for (let o = 0; o < 60; o++) {
    const k = Math.abs(track.pts[(i0 + o) % track.count].curvature);
    if (k > kmax) kmax = k;
  }
  const vt = Math.min(33, Math.sqrt(1.5 * 9.81 * 0.7 / kmax));
  const Ld = Math.min(18, Math.max(5, 4 + 0.6 * st.u));
  const target = track.pointAt(st.s + Ld);
  const dx = target.x - st.x, dy = target.y - st.y;
  const cosH = Math.cos(st.heading), sinH = Math.sin(st.heading);
  const localLeft = -dx * sinH + dy * cosH;
  const delta = Math.atan2(2 * (K.a + K.b) * localLeft, Ld * Ld);
  return {
    throttle: st.u < vt ? 1 : 0,
    brake: st.u > vt + 0.5 ? Math.min(1, (st.u - vt) / 3) : 0,
    reverse: 0,
    steer: Math.max(-1, Math.min(1, delta * 4.5))
  };
}

Render.init(canvas);
let frames = 0, prevS = st.s, laps = 0;
for (let i = 0; i < 120 * 200; i++) {
  Physics.step(st, botCommand(1 / 120), 1 / 120, track);
  if (prevS > track.length * 0.75 && st.s < track.length * 0.25) laps++;
  prevS = st.s;
  if (i % 2 === 0) {
    Render.render(st, track, timing, 1 / 60, {
      paused: i === 3000, hintAlpha: i < 100 ? 1 : 0
    });
    frames++;
  }
}
assert(laps >= 1);
assert(stats.fills > 0);
assert(stats.wallSegments > 0);
console.log('OK rendu normal :', frames, 'frames |', laps,
  'passages ligne |', stats.wallSegments, 'segments de murs |', stats.clips, 'découpages');

const spin = Physics.createState(track, 4, 0);
spin.u = 25;
spin.rpm = 10000;
const clipsBeforeSpin = stats.clips;
let spinFrames = 0;
for (let i = 0; i < 1200; i++) {
  Physics.step(spin, { throttle: 0.3, brake: 0, reverse: 0, steer: 1 }, 1 / 120, track);
  if (i % 2 === 0) {
    Render.render(spin, track, timing, 1 / 60, { paused: false, hintAlpha: 0 });
    spinFrames++;
  }
}
assert([spin.x, spin.y, spin.u, spin.v, spin.r].every(Number.isFinite));
assert(stats.clips > clipsBeforeSpin);
console.log('OK tête-à-queue :', spinFrames, 'frames finies |', stats.clips - clipsBeforeSpin, 'découpages près caméra');

st.u = 0;
st.v = 10;
stats.texts = [];
Render.render(st, track, timing, 1 / 60, { paused: false, hintAlpha: 0 });
assert(stats.texts.includes('36'));
console.log('OK HUD : vitesse totale en glissement latéral = 36 km/h');
console.log('\nTOUS LES TESTS DE RENDU PASSENT');
