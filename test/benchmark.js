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
    for (let o = 0; o < 300; o++) {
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

console.log('\n=== RENDU JAVASCRIPT — NON MESURÉ ===');
console.log('Benchmark de rendu historique non compatible avec l’API Three.js actuelle; aucune mesure de rendu revendiquée.');
process.exit(0);

console.log('\n=== RENDU ===');
console.log('Non mesuré : ce benchmark de rendu Canvas historique ne correspond pas au rendu Three.js/WebGL actuel. Utiliser render-smoke.js pour la validation fonctionnelle.');
