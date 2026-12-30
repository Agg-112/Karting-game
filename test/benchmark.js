const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { performance } = require('perf_hooks');
const Track = require('../js/track.js');
const Physics = require('../js/physics.js');

const K = Physics.KART;
const DT = 1 / 120;

function summary(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const at = p => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  return {
    avg: values.reduce((a, b) => a + b, 0) / values.length,
    p50: at(0.50),
    p95: at(0.95),
    p99: at(0.99),
    max: sorted[sorted.length - 1]
  };
}

function makeBot(track, st) {
  let stuckTime = 0, recovering = 0, prevS = st.s;
  const data = { laps: 0, offTime: 0, anyWheelOffTime: 0, wallHits: 0, maxSpeed: 0 };
  function command(dt) {
    let kmax = 1e-6;
    const i0 = Math.floor(st.s / track.segment);
    for (let o = 0; o < 60; o++) {
      const k = Math.abs(track.pts[(i0 + o) % track.count].curvature);
      if (k > kmax) kmax = k;
    }
    const vt = Math.min(33, Math.sqrt(1.5 * 9.81 * 0.7 / kmax));
    let throttle = st.u < vt ? 1 : 0;
    let brake = st.u > vt + 0.5 ? Math.min(1, (st.u - vt) / 3) : 0;
    const planarSpeed = Math.hypot(st.u, st.v);
    if ((st.wall || planarSpeed < 1) && recovering === 0) stuckTime += dt;
    else stuckTime = Math.max(0, stuckTime - dt * 0.5);
    if (stuckTime > 1.2) { recovering = 1.5; stuckTime = 0; }
    if (recovering > 0) { recovering -= dt; throttle = 0; brake = 0; }
    const reverse = recovering > 0 ? 1 : 0;
    const Ld = Math.min(18, Math.max(5, 4 + 0.6 * st.u));
    const target = track.pointAt(st.s + Ld);
    const dx = target.x - st.x, dy = target.y - st.y;
    const cosH = Math.cos(st.heading), sinH = Math.sin(st.heading);
    const localLeft = -dx * sinH + dy * cosH;
    const delta = Math.atan2(2 * (K.a + K.b) * localLeft, Ld * Ld);
    let steer = Math.max(-1, Math.min(1, delta * 4.5));
    if (recovering > 0) steer = -steer;
    return { throttle, brake, reverse, steer };
  }
  function afterStep(dt) {
    if (st.allWheelsOff) data.offTime += dt;
    if (st.offTrack) data.anyWheelOffTime += dt;
    if (st.wall) data.wallHits++;
    data.maxSpeed = Math.max(data.maxSpeed, Math.hypot(st.u, st.v) * 3.6);
    if (prevS > track.length * 0.75 && st.s < track.length * 0.25) data.laps++;
    prevS = st.s;
  }
  return { command, afterStep, data };
}

function clippedArea(points, w, h) {
  let poly = points.map(p => ({ x: p.x, y: p.y }));
  const edges = [
    { inside: p => p.x >= 0, intersect: (a, b) => { const t = (0 - a.x) / (b.x - a.x || 1e-30); return { x: 0, y: a.y + t * (b.y - a.y) }; } },
    { inside: p => p.x <= w, intersect: (a, b) => { const t = (w - a.x) / (b.x - a.x || 1e-30); return { x: w, y: a.y + t * (b.y - a.y) }; } },
    { inside: p => p.y >= 0, intersect: (a, b) => { const t = (0 - a.y) / (b.y - a.y || 1e-30); return { x: a.x + t * (b.x - a.x), y: 0 }; } },
    { inside: p => p.y <= h, intersect: (a, b) => { const t = (h - a.y) / (b.y - a.y || 1e-30); return { x: a.x + t * (b.x - a.x), y: h }; } }
  ];
  for (const edge of edges) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const cur = poly[i], prev = poly[(i + poly.length - 1) % poly.length];
      const ci = edge.inside(cur), pi = edge.inside(prev);
      if (ci) {
        if (!pi) out.push(edge.intersect(prev, cur));
        out.push(cur);
      } else if (pi) out.push(edge.intersect(prev, cur));
    }
    poly = out;
    if (!poly.length) return 0;
  }
  let area = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) / 2;
}

const buildStart = performance.now();
for (let i = 0; i < 1000; i++) Track.build();
const trackBuildMs = (performance.now() - buildStart) / 1000;
const track = Track.build();

console.log('=== PHYSIQUE ===');
{
  const warm = Physics.createState(track, 4, 0);
  const warmBot = makeBot(track, warm);
  for (let i = 0; i < 5000; i++) {
    Physics.step(warm, warmBot.command(DT), DT, track);
    warmBot.afterStep(DT);
  }
}
const st = Physics.createState(track, 4, 0);
const bot = makeBot(track, st);
const stepTimes = [];
let finite = true, maxLateral = 0;
const STEPS = 120 * 600;
for (let i = 0; i < STEPS; i++) {
  const cmd = bot.command(DT);
  const t0 = performance.now();
  Physics.step(st, cmd, DT, track);
  stepTimes.push(performance.now() - t0);
  bot.afterStep(DT);
  finite = finite && [st.x, st.y, st.heading, st.u, st.v, st.r, st.rpm].every(Number.isFinite);
  maxLateral = Math.max(maxLateral, Math.abs(st.lateral));
}
const physics = summary(stepTimes);
console.log(JSON.stringify({
  trackBuildMs,
  simulatedSeconds: STEPS * DT,
  steps: STEPS,
  msPerStep: physics,
  physicsMsPerSimulatedSecond: physics.avg * 120,
  physicsPercentOfOneCore: physics.avg * 120 / 10,
  physicsMsPer60fpsFrame: physics.avg * 2,
  laps: bot.data.laps,
  offTrackSeconds: bot.data.offTime,
  anyWheelOffTrackSeconds: bot.data.anyWheelOffTime,
  wallHits: bot.data.wallHits,
  maxSpeedKmh: bot.data.maxSpeed,
  maxAbsLateralM: maxLateral,
  wallLimitM: track.wallDist,
  finite
}, null, 2));

console.log('\n=== RENDU JAVASCRIPT — RASTERISATION NON MESURÉE ===');
const WIDTH = 1440, HEIGHT = 900, DPR = 2;
const statNames = ['projections', 'cameraPoints', 'sections', 'quadsAttempted', 'clips',
  'wallSegments', 'cssPixels', 'fillRects', 'roundRects', 'fills', 'fillTexts'];
const stats = {};
function resetStats() { for (const key of statNames) stats[key] = 0; }
resetStats();

function rectArea(x, y, w, h) {
  if ([x, y, w, h].every(v => Math.abs(v) < 2)) return 0;
  const x1 = Math.max(0, Math.min(x, x + w)), x2 = Math.min(WIDTH, Math.max(x, x + w));
  const y1 = Math.max(0, Math.min(y, y + h)), y2 = Math.min(HEIGHT, Math.max(y, y + h));
  return Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
}

let pathPoints = [];
function validate(args) {
  for (const arg of args) {
    if (typeof arg === 'number' && !Number.isFinite(arg)) throw new Error('Coordonnée non finie');
  }
}
const noop = () => {};
const gradient = { addColorStop: noop };
const ctx = {
  setTransform: noop,
  createLinearGradient: () => gradient,
  save: noop, restore: noop, translate: noop, rotate: noop, scale: noop,
  closePath: noop, stroke: noop,
  beginPath: () => { pathPoints = []; },
  moveTo: (x, y) => { validate([x, y]); pathPoints.push({ x, y }); },
  lineTo: (x, y) => { validate([x, y]); pathPoints.push({ x, y }); },
  ellipse: (...args) => validate(args),
  arc: (...args) => validate(args),
  fill: () => {
    stats.fills++;
    if (pathPoints.length >= 3) stats.cssPixels += clippedArea(pathPoints, WIDTH, HEIGHT);
    pathPoints = [];
  },
  fillRect: (x, y, w, h) => {
    validate([x, y, w, h]);
    stats.fillRects++;
    stats.cssPixels += rectArea(x, y, w, h);
  },
  roundRect: (x, y, w, h) => {
    validate([x, y, w, h]);
    stats.roundRects++;
    pathPoints.push({ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h });
  },
  fillText: (...args) => { validate(args); stats.fillTexts++; }
};
const canvas = { getContext: () => ctx, style: {}, width: 0, height: 0 };
const sandbox = {
  console, stats, Physics,
  window: { innerWidth: WIDTH, innerHeight: HEIGHT, devicePixelRatio: DPR, addEventListener: noop }
};
vm.createContext(sandbox);
let code = fs.readFileSync(path.join(__dirname, '../js/render.js'), 'utf8');
function inject(from, to) {
  if (!code.includes(from)) throw new Error('Injection benchmark introuvable : ' + from);
  code = code.replace(from, to);
}
inject('function project(wx, wy, h) {', 'function project(wx, wy, h) { stats.projections++;');
inject('function updateCameraPoint(p, wx, wy, h) {',
  'function updateCameraPoint(p, wx, wy, h) { stats.projections++; stats.cameraPoints++;');
inject('function clipNear(points) {', 'function clipNear(points) { stats.clips++;');
inject('function drawTireWallSegment(A, B, side, index) {',
  'function drawTireWallSegment(A, B, side, index) { stats.wallSegments++;');
inject('function quad(a, b, c, d, fill) {', 'function quad(a, b, c, d, fill) { stats.quadsAttempted++;');
inject('var startS = cam.s - BEHIND;', 'stats.sections += count + 1;\n    var startS = cam.s - BEHIND;');
vm.runInContext(code, sandbox, { filename: 'render-benchmark.js' });
const Render = sandbox.Render;
Render.init(canvas);

const rst = Physics.createState(track, 4, 0);
const rbot = makeBot(track, rst);
const timing = { lap: 1, time: 0, last: null, best: null, invalid: false, started: true };
const frameTimes = [], frameStats = [];
function renderFrame(measure, state = rst, paused = false) {
  resetStats();
  const t0 = performance.now();
  Render.render(state, track, timing, 1 / 60, { paused, hintAlpha: 0 });
  const ms = performance.now() - t0;
  if (measure) {
    frameTimes.push(ms);
    const row = { ms };
    for (const key of statNames) row[key] = stats[key];
    frameStats.push(row);
  }
}
for (let i = 0; i < 600; i++) {
  for (let j = 0; j < 2; j++) {
    Physics.step(rst, rbot.command(DT), DT, track);
    rbot.afterStep(DT);
  }
  renderFrame(false);
}
const FRAMES = 7200;
for (let i = 0; i < FRAMES; i++) {
  for (let j = 0; j < 2; j++) {
    Physics.step(rst, rbot.command(DT), DT, track);
    rbot.afterStep(DT);
  }
  renderFrame(true);
}
const render = summary(frameTimes);
const avg = key => frameStats.reduce((a, b) => a + b[key], 0) / frameStats.length;
console.log(JSON.stringify({
  resolutionCss: [WIDTH, HEIGHT],
  devicePixelRatio: DPR,
  backingPixels: WIDTH * HEIGHT * DPR * DPR,
  frames: FRAMES,
  jsMsPerFrameExcludingRasterization: render,
  avgPerFrame: {
    projections: avg('projections'),
    sections: avg('sections'),
    quadsAttempted: avg('quadsAttempted'),
    clips: avg('clips'),
    wallSegments: avg('wallSegments'),
    fillRects: avg('fillRects'),
    roundRects: avg('roundRects'),
    fills: avg('fills'),
    cssPixelsFilledApprox: avg('cssPixels'),
    backingMegapixelsFilledApprox: avg('cssPixels') * DPR * DPR / 1e6,
    overdrawRatioApprox: avg('cssPixels') / (WIDTH * HEIGHT)
  },
  renderLaps: rbot.data.laps,
  canvasBufferMiBOneBuffer: WIDTH * HEIGHT * DPR * DPR * 4 / 1048576,
  note: 'Canvas factice : JavaScript et dessins comptés, rasterisation GPU/CPU réelle non mesurée.'
}, null, 2));

console.log('\n=== TÊTE-À-QUEUE FORCÉS ===');
const spin = Physics.createState(track, 4, 0);
spin.u = 25;
spin.rpm = 10000;
const spinTimes = [];
let spinClips = 0, spinWalls = 0, spinFrames = 0;
for (let i = 0; i < 1200; i++) {
  Physics.step(spin, { throttle: 0.3, brake: 0, reverse: 0, steer: 1 }, DT, track);
  if (i % 2 === 0) {
    resetStats();
    const t0 = performance.now();
    Render.render(spin, track, timing, 1 / 60, { paused: false, hintAlpha: 0 });
    spinTimes.push(performance.now() - t0);
    spinClips += stats.clips;
    spinWalls += stats.wallSegments;
    spinFrames++;
  }
}
console.log(JSON.stringify({
  frames: spinFrames,
  jsMsPerFrame: summary(spinTimes),
  clips: spinClips,
  wallSegments: spinWalls,
  finite: [spin.x, spin.y, spin.u, spin.v, spin.r].every(Number.isFinite)
}, null, 2));

if (global.gc) {
  global.gc();
  console.log('\nHeap Node après GC (MiB, indicatif) :', (process.memoryUsage().heapUsed / 1048576).toFixed(2));
}
