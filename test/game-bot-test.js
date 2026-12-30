const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { performance } = require('perf_hooks');
const root = path.join(__dirname, '..');
const Track = require(path.join(root, 'js/track.js'));
const Physics = require(path.join(root, 'js/physics.js'));
const K = Physics.KART;
const DT = 1 / 120;
const LOOKAHEAD_POINTS = 300;
const SPEED_SCALE = 0.7;
const STEER_GAIN = 4.5;
const TARGET_LAPS = 1;
const track = Track.build();
const rafs = [];
const documentListeners = {};
const windowListeners = {};
const metrics = { steps: 0, offTime: 0, anyWheelOffTime: 0, wallHits: 0, maxSpeed: 0 };
let physicsFinite = true;
let stuckTime = 0, recovering = 0;
function command(st, dt) {
  let kmax = 1e-6;
  const i0 = Math.floor(st.s / track.segment);
  for (let o = 0; o < LOOKAHEAD_POINTS; o++) kmax = Math.max(kmax, Math.abs(track.pts[(i0 + o) % track.count].curvature));
  const vt = Math.min(33, Math.sqrt(1.5 * 9.81 * 0.7 / kmax)) * SPEED_SCALE;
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
  let steer = Math.max(-1, Math.min(1, delta * STEER_GAIN));
  if (recovering > 0) steer = -steer;
  return { throttle, brake, reverse, steer };
}
const physicsWrapper = {
  KART: K,
  createState(tr, s, lateral) { return Physics.createState(tr, s, lateral); },
  step(st, _cmd, dt, tr) {
    Physics.step(st, command(st, dt), dt, tr);
    physicsFinite = physicsFinite && [st.x, st.y, st.heading, st.u, st.v, st.r, st.rpm].every(Number.isFinite);
    metrics.steps++;
    if (st.allWheelsOff) metrics.offTime += dt;
    if (st.offTrack) metrics.anyWheelOffTime += dt;
    if (st.wall) metrics.wallHits++;
    metrics.maxSpeed = Math.max(metrics.maxSpeed, Math.hypot(st.u, st.v) * 3.6);
  }
};
let latest = null, lastLap = 1, invalidSeen = false, saves = 0;
const lapRecords = [];
let callbacks;
const box = {
  console,
  Track: { build: () => track }, Physics: physicsWrapper,
  window: { addEventListener: (name, fn) => { (windowListeners[name] || (windowListeners[name] = [])).push(fn); } },
  document: { hidden: false, getElementById: () => ({}), addEventListener: (name, fn) => { documentListeners[name] = fn; } },
  requestAnimationFrame: fn => { rafs.push(fn); return rafs.length; },
  localStorage: { getItem: () => null, setItem() { saves++; } },
  Input: { init(cb) { callbacks = cb; }, state: () => ({ throttle: 0, brake: 0, reverse: 0, steer: 0 }) },
  Sound: { ensure() {}, update() {}, setPaused() {}, toggleMute() {} },
  Render: {
    init() {}, build() {}, makeKart() {}, setPaused() {}, toggleCamera() {},
    render(st, tr, timing) {
      latest = { lap: timing.lap, time: timing.time, last: timing.last, best: timing.best, invalid: timing.invalid, started: timing.started };
      if (timing.invalid) invalidSeen = true;
      if (timing.lap !== lastLap) {
        lapRecords.push({ lap: timing.lap - 1, last: timing.last, best: timing.best, invalidDuringLap: invalidSeen });
        invalidSeen = false;
        lastLap = timing.lap;
      }
    }
  }
};
vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(root, 'js/game.js'), 'utf8'), box, { filename: 'game.js' });
for (const fn of windowListeners.DOMContentLoaded || []) fn();
callbacks.onFirstInput();
const startedAt = performance.now();
let clock = 0;
while (lapRecords.length < TARGET_LAPS && clock < 1300000) {
  const fn = rafs.shift();
  if (!fn) throw new Error('La boucle de jeu s’est arrêtée');
  clock += 1000 / 60;
  fn(clock);
}
const elapsedWall = (performance.now() - startedAt) / 1000;
const finite = physicsFinite && latest && Object.values(latest).every(v => typeof v !== 'number' || Number.isFinite(v));
const result = { simulatedSeconds: clock / 1000, wallSeconds: elapsedWall, completedLaps: lapRecords.length, lapRecords, latest, saves, metrics, finite, trackLength: track.length };
console.log(JSON.stringify(result, null, 2));
assert(finite, 'état physique et chrono finis');
assert.equal(lapRecords.length, TARGET_LAPS, 'tour complet franchi');
assert.equal(lapRecords[0].invalidDuringLap, false, 'tour non invalidé');
assert(Number.isFinite(lapRecords[0].best), 'record enregistré');
assert(saves > 0, 'record persisté');
assert.equal(metrics.offTime, 0, 'aucune sortie avec quatre roues dehors');
assert.equal(metrics.anyWheelOffTime, 0, 'aucune roue hors piste');
assert.equal(metrics.wallHits, 0, 'aucun contact mural');
console.log('PASS game bot: tour réel valide, checkpoints ordonnés et record persisté');
