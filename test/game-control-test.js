const fs = require('fs');
const vm = require('vm');
const path = require('path');
const Track = require('../js/track.js');
const Physics = require('../js/physics.js');
const root = path.join(__dirname, '..');
const gameSource = fs.readFileSync(path.join(root, 'js/game.js'), 'utf8');
const track = Track.build();
const K = Physics.KART;
const DT = 1 / 120;

function runScenario(hz, gain) {
  const rafs = [], windowListeners = {}, documentListeners = {};
  const reactionSteps = Math.round(120 / hz);
  const metrics = { steps: 0, maxBeta: 0, maxR: 0, maxSpeed: 0, offTime: 0, anyOff: 0, walls: 0, firstSpin: null, finite: true };
  let activeState = null, callbacks = null, held = 0, driverStep = 0, desired = null;
  function command(st) {
    let kmax = 1e-6;
    const i0 = Math.floor(st.s / track.segment);
    for (let o = 0; o < 300; o++) kmax = Math.max(kmax, Math.abs(track.pts[(i0 + o) % track.count].curvature));
    const vt = Math.min(33, Math.sqrt(1.5 * 9.81 * 0.7 / kmax));
    const throttle = st.u < vt ? 1 : 0;
    const brake = st.u > vt + 0.5 ? Math.min(1, (st.u - vt) / 3) : 0;
    const Ld = Math.min(18, Math.max(5, 4 + 0.6 * st.u));
    const target = track.pointAt(st.s + Ld);
    const dx = target.x - st.x, dy = target.y - st.y;
    const cosH = Math.cos(st.heading), sinH = Math.sin(st.heading);
    const localLeft = -dx * sinH + dy * cosH;
    const delta = Math.atan2(2 * (K.a + K.b) * localLeft, Ld * Ld);
    const analog = Math.max(-1, Math.min(1, delta * gain));
    if (driverStep % reactionSteps === 0) held = Math.abs(analog) > 0.08 ? Math.sign(analog) : 0;
    return { throttle, brake, lightBrake: 0, reverse: 0, steer: held };
  }
  const physics = {
    KART: K,
    createState(tr, s, lateral) { return activeState = Physics.createState(tr, s, lateral); },
    step(st, cmd, dt, tr) {
      driverStep++;
      Physics.step(st, cmd, dt, tr);
      const speed = Math.hypot(st.u, st.v), beta = Math.atan2(st.v, st.u);
      metrics.steps++;
      metrics.finite = metrics.finite && [st.x, st.y, st.heading, st.u, st.v, st.r, st.rpm].every(Number.isFinite);
      metrics.maxBeta = Math.max(metrics.maxBeta, Math.abs(beta) * 180 / Math.PI);
      metrics.maxR = Math.max(metrics.maxR, Math.abs(st.r));
      metrics.maxSpeed = Math.max(metrics.maxSpeed, speed * 3.6);
      if (st.allWheelsOff) metrics.offTime += dt;
      if (st.offTrack) metrics.anyOff += dt;
      if (st.wall) metrics.walls++;
      if (Math.abs(beta) > Math.PI / 4 && speed > 2 && !metrics.firstSpin) metrics.firstSpin = { time: metrics.steps * dt, speed: speed * 3.6, beta: beta * 180 / Math.PI, filteredSteer: cmd.steer, desiredSteer: desired.steer };
    }
  };
  const box = {
    console,
    Track: { build: () => track }, Physics: physics,
    window: { addEventListener: (name, fn) => { (windowListeners[name] || (windowListeners[name] = [])).push(fn); } },
    document: { hidden: false, getElementById: () => ({ addEventListener() {}, focus() {}, classList: { toggle() {} }, style: {} }), addEventListener: (name, fn) => { documentListeners[name] = fn; } },
    requestAnimationFrame: fn => { rafs.push(fn); return rafs.length; },
    localStorage: { getItem: () => null, setItem() {} },
    Input: { init(cb) { callbacks = cb; }, state() { return desired = command(activeState); } },
    Sound: { ensure() {}, update() {}, setPaused() {}, toggleMute() {} },
    Render: { init() {}, build() {}, makeKart() {}, setPaused() {}, toggleCamera() {}, render() {} }
  };
  vm.createContext(box);
  vm.runInContext(gameSource, box, { filename: 'game.js' });
  for (const fn of windowListeners.DOMContentLoaded || []) fn();
  callbacks.onFirstInput();
  let clock = 0;
  while (clock < 120000) {
    const fn = rafs.shift();
    if (!fn) throw new Error('La boucle de jeu s’est arrêtée');
    clock += 1000 / 60;
    fn(clock);
  }
  return { hz, gain, ...metrics, finalSpeed: Math.hypot(activeState.u, activeState.v) * 3.6, finalS: activeState.s };
}

let failures = 0;
function check(name, condition, detail) {
  console.log((condition ? 'PASS ' : 'DEFAUT ') + name + (detail ? ' — ' + detail : ''));
  if (!condition) failures++;
}
for (const hz of [10, 5]) for (const gain of [4.5, 8, 12]) {
  const result = runScenario(hz, gain);
  const label = `clavier ${hz} Hz, gain ${gain}`;
  console.log(JSON.stringify(result));
  check(label + ' : état fini', result.finite);
  check(label + ' : pas de tête-à-queue', result.firstSpin === null, result.firstSpin ? JSON.stringify(result.firstSpin) : 'dérive max ' + result.maxBeta.toFixed(2) + '°');
  check(label + ' : pas de sortie de piste', result.offTime === 0 && result.anyOff === 0, result.offTime.toFixed(3) + ' / ' + result.anyOff.toFixed(3) + ' s');
  check(label + ' : pas de contact mural', result.walls === 0, String(result.walls));
  check(label + ' : progression sans blocage', result.finalSpeed > 60 && result.finalS > 1700, result.finalSpeed.toFixed(2) + ' km/h, s=' + result.finalS.toFixed(1));
}
console.log(failures === 0 ? 'TOUS LES CONTROLES DE STABILITE CLAVIER PASSENT' : failures + ' DEFAUT(S) DE STABILITE CLAVIER');
process.exit(failures ? 1 : 0);
