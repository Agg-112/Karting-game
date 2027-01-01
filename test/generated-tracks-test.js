const assert = require('assert');
const Track = require('../js/track.js');
const Physics = require('../js/physics.js');
const DT = 1 / 120;
const K = Physics.KART;

function geometryCheck(id) {
  const track = Track.build(id), pts = track.pts, n = pts.length;
  let minRadius = Infinity, intersections = 0;
  for (const p of pts) if (Math.abs(p.curvature) > 1e-9) minRadius = Math.min(minRadius, 1 / Math.abs(p.curvature));
  function orient(a, b, c) { return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); }
  function crosses(a, b, c, d) { return orient(a, b, c) * orient(a, b, d) < 0 && orient(c, d, a) * orient(c, d, b) < 0; }
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    if (crosses(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) intersections++;
  }
  assert(track.length > 700 && track.count === 720, id + ' doit être un circuit complet');
  assert(minRadius > 15, id + ' a un virage trop fermé: ' + minRadius);
  assert.strictEqual(intersections, 0, id + ' ne doit pas se croiser');
  return { id, length: track.length, minRadius, intersections };
}

function drive(id, kart) {
  Physics.selectKart(kart);
  const track = Track.build(id), st = Physics.createState(track, 4, 0);
  let prevS = st.s, held = 0, stuck = 0, recovering = 0, laps = 0, lapTime = null;
  let maxSpeed = 0, maxBeta = 0, offTime = 0, anyOff = 0, walls = 0, firstSpin = null, finite = true;
  const maxSeconds = id === 'nurburgring' ? 500 : 240;
  for (let i = 0; i < 120 * maxSeconds && !laps; i++) {
    let kmax = 1e-6;
    const i0 = Math.floor(st.s / track.segment);
    for (let o = 0; o < 300; o++) kmax = Math.max(kmax, Math.abs(track.pts[(i0 + o) % track.count].curvature));
    const vt = Math.min(33, Math.sqrt(1.5 * 9.81 * 0.7 / kmax));
    let throttle = st.u < vt ? 1 : 0, brake = st.u > vt + 0.5 ? Math.min(1, (st.u - vt) / 3) : 0;
    const speed = Math.hypot(st.u, st.v);
    if ((st.wall || speed < 1) && recovering === 0) stuck += DT;
    else stuck = Math.max(0, stuck - DT * 0.5);
    if (stuck > 1.2) { recovering = 1.5; stuck = 0; }
    if (recovering > 0) { recovering -= DT; throttle = 0; brake = 0; }
    const reverse = recovering > 0 ? 1 : 0;
    const Ld = Math.min(18, Math.max(5, 4 + 0.6 * st.u)), target = track.pointAt(st.s + Ld);
    const dx = target.x - st.x, dy = target.y - st.y, cosH = Math.cos(st.heading), sinH = Math.sin(st.heading);
    const localLeft = -dx * sinH + dy * cosH;
    const delta = Math.atan2(2 * (K.a + K.b) * localLeft, Ld * Ld);
    let steer = Math.max(-1, Math.min(1, delta * 4.5));
    if (i % 6 === 0) held = Math.abs(steer) > 0.08 ? Math.sign(steer) : 0;
    steer = held;
    if (recovering > 0) steer = -steer;
    Physics.step(st, { throttle, brake, lightBrake: 0, reverse, steer }, DT, track);
    const beta = Math.atan2(st.v, st.u);
    finite = finite && [st.x, st.y, st.heading, st.u, st.v, st.r, st.rpm].every(Number.isFinite);
    maxBeta = Math.max(maxBeta, Math.abs(beta));
    maxSpeed = Math.max(maxSpeed, Math.hypot(st.u, st.v) * 3.6);
    if (st.allWheelsOff) offTime += DT;
    if (st.offTrack) anyOff += DT;
    if (st.wall) walls++;
    if (Math.abs(beta) > Math.PI / 4 && Math.hypot(st.u, st.v) > 2 && !firstSpin) firstSpin = i * DT;
    if (prevS > track.length * 0.75 && st.s < track.length * 0.25) { laps++; lapTime = i * DT; }
    prevS = st.s;
  }
  return { id, kart, laps, lapTime, maxSpeed, maxBeta: maxBeta * 180 / Math.PI,
    offTime, anyOff, walls, firstSpin, finite, finalSpeed: Math.hypot(st.u, st.v) * 3.6 };
}

let failures = 0;
function check(name, condition, detail) { console.log((condition ? 'PASS ' : 'DEFAUT ') + name + (detail ? ' — ' + detail : '')); if (!condition) failures++; }
for (const id of ['coastal', 'forest']) console.log(JSON.stringify(geometryCheck(id)));
for (const id of ['nurburgring', 'coastal', 'forest']) {
  for (const kart of ['classic', 'sprint', 'endurance']) {
    const result = drive(id, kart);
    console.log(JSON.stringify(result));
    const label = id + ' / ' + kart;
    check(label + ' : tour terminé', result.laps === 1 && result.lapTime > 30 && result.lapTime < 500, String(result.lapTime));
    check(label + ' : état fini', result.finite);
    check(label + ' : pas de tête-à-queue', result.firstSpin === null, 'dérive max ' + result.maxBeta.toFixed(2) + '°');
    check(label + ' : pas de sortie complète', result.offTime === 0, result.offTime.toFixed(3) + ' s');
    check(label + ' : sorties partielles limitées', result.anyOff < 5, result.anyOff.toFixed(3) + ' s');
    check(label + ' : pas de mur', result.walls === 0, String(result.walls));
    check(label + ' : pas de blocage', result.finalSpeed > 5, result.finalSpeed.toFixed(2) + ' km/h');
  }
}
Physics.selectKart('classic');
console.log(failures === 0 ? 'TOUS LES CIRCUITS ET KARTS SONT JOUABLES' : failures + ' DEFAUT(S) CIRCUIT/KART');
process.exit(failures ? 1 : 0);
