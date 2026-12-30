const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = process.env.KART_ROOT || path.join(__dirname, '..');
const elements = {};
const classCalls = [];
const ctx = new Proxy({}, { get(o, k) { if (!(k in o)) o[k] = () => {}; return o[k]; }, set(o, k, v) { o[k] = v; return true; } });
function element(id) {
  if (!elements[id]) elements[id] = { hidden: true, style: {}, textContent: '', width: 348, height: 234,
    classList: { toggle(name, force) { classCalls.push({ id, name, force }); } },
    getContext() { return ctx; } };
  return elements[id];
}
const box = { console, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
  window: { innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, addEventListener() {} },
  document: { getElementById: element } };
vm.createContext(box);
function run(file) { vm.runInContext(fs.readFileSync(path.join(root, 'js', file), 'utf8'), box, { filename: file }); }
run('three.min.js');
const groups = [];
const instanced = [];
const lights = [];
const OriginalGroup = box.THREE.Group;
const OriginalInstanced = box.THREE.InstancedMesh;
const OriginalDirectionalLight = box.THREE.DirectionalLight;
box.THREE.Group = class extends OriginalGroup { constructor(...args) { super(...args); groups.push(this); } };
box.THREE.InstancedMesh = class extends OriginalInstanced { constructor(...args) { super(...args); instanced.push(this); } };
box.THREE.DirectionalLight = class extends OriginalDirectionalLight { constructor(...args) { super(...args); lights.push(this); } };
for (const file of ['track-data.js', 'track.js', 'physics.js', 'render.js']) run(file);
box.THREE.WebGLRenderer = class { constructor() { this.shadowMap = {}; } setPixelRatio() {} setSize() {} render() {} };
box.Render.init({});
const track = box.Track.build();
box.Render.build(track);
box.Render.makeKart();
const st = box.Physics.createState(track, 10, 0);
st.wheelSteer = [0.11, 0.22, 0, 0];
st.u = 0;
const timing = { lap: 1, time: 0, last: null, best: null, invalid: false, started: true };
box.Render.render(st, track, timing, 1 / 60, { paused: false, started: true, track });
const K = box.Physics.KART;
const steerGroups = groups.filter(g => g.children.length === 1 && g.children[0].isGroup && [K.a, -K.b].some(x => Math.abs(g.position.x - x) < 0.001));
const wheels = steerGroups.map(g => ({ x: Number(g.position.x.toFixed(2)), z: Number(g.position.z.toFixed(2)), steering: Number(g.rotation.y.toFixed(3)) }));
console.log('Groupes de direction réels :', wheels);
let failures = 0;
function check(name, condition, detail) { console.log((condition ? 'PASS ' : 'DEFAUT ') + name + (detail ? ' — ' + detail : '')); if (!condition) failures++; }
check('quatre groupes de direction identifiés', steerGroups.length === 4, String(steerGroups.length));
const front = steerGroups.filter(g => g.position.x > 0);
const rear = steerGroups.filter(g => g.position.x < 0);
check('les roues avant sont celles qui braquent', front.length === 2 && front.every(g => Math.abs(g.rotation.y) > 0.01), JSON.stringify(wheels));
check('les roues arrière ne braquent pas', rear.length === 2 && rear.every(g => Math.abs(g.rotation.y) < 1e-9), JSON.stringify(wheels));
const positionsMatch = steerGroups.length === 4 && steerGroups.every(g => {
  const halfTrack = g.position.x > 0 ? K.halfTrackFront : K.halfTrackRear;
  return Math.abs(Math.abs(g.position.z) - halfTrack) < 0.001 && Math.abs(g.position.y - (K.wheelRadius + 0.02)) < 0.001;
});
check('positions des roues alignées sur Physics.KART', positionsMatch, JSON.stringify(wheels));
const radiiMatch = steerGroups.length === 4 && steerGroups.every(g => Math.abs(g.children[0].children[0].geometry.parameters.radiusTop - K.wheelRadius) < 1e-6);
check('rayon visuel des roues aligné sur Physics.KART', radiiMatch, 'physique ' + K.wheelRadius);
function nearestGlobal(x, y) {
  let best = Infinity, bestIndex = 0, bestT = 0, bestX = 0, bestY = 0;
  for (let i = 0; i < track.count; i++) {
    const a = track.pts[i];
    const t = a.len2 > 1e-9 ? Math.max(0, Math.min(1, ((x - a.x) * a.dx + (y - a.y) * a.dy) / a.len2)) : 0;
    const px = a.x + a.dx * t, py = a.y + a.dy * t;
    const d2 = (x - px) ** 2 + (y - py) ** 2;
    if (d2 < best) { best = d2; bestIndex = i; bestT = t; bestX = px; bestY = py; }
  }
  const s = (bestIndex + bestT) * track.length / track.count;
  const p = track.pointAt(s);
  const lx = -Math.sin(p.heading), ly = Math.cos(p.heading);
  return (x - bestX) * lx + (y - bestY) * ly;
}
const tireMeshes = instanced.filter(im => im.geometry && im.geometry.parameters && (im.geometry.parameters.radiusTop || 0) >= 0.4 && (im.geometry.parameters.radiusTop || 0) <= 0.5 && (im.geometry.parameters.height || 0) >= 0.7 && (im.geometry.parameters.height || 0) <= 0.9);
const matrix = new box.THREE.Matrix4();
const position = new box.THREE.Vector3();
const wallMeasurements = [];
for (const im of tireMeshes) {
  if (!im.count) continue;
  im.getMatrixAt(0, matrix);
  position.setFromMatrixPosition(matrix);
  const lateral = nearestGlobal(position.x, -position.z);
  wallMeasurements.push({ center: Number(Math.abs(lateral).toFixed(3)), innerFace: Number((Math.abs(lateral) - im.geometry.parameters.radiusTop).toFixed(3)) });
}
console.log('Murs visuels mesurés :', wallMeasurements, '| collision physique :', track.wallDist);
check('murs de pneus visuels détectés', wallMeasurements.length > 0);
check('face interne visuelle alignée sur la collision', wallMeasurements.length > 0 && wallMeasurements.every(m => Math.abs(m.innerFace - track.wallDist) < 0.1), JSON.stringify(wallMeasurements));
let edgeMax = 0;
for (const mesh of groups[0].children) {
  const attr = mesh.geometry && mesh.geometry.attributes && mesh.geometry.attributes.position;
  if (!attr) continue;
  let band = attr.count > 0;
  for (let i = 0; i < attr.count; i++) if (Math.abs(attr.getY(i) - 0.04) > 1e-6) { band = false; break; }
  if (!band) continue;
  for (let i = 0; i < attr.count; i++) {
    const s = (Math.floor(i / 2) % track.count) * track.length / track.count;
    const p = track.pointAt(s);
    const lx = -Math.sin(p.heading), ly = Math.cos(p.heading);
    const x = attr.getX(i), y = -attr.getZ(i);
    edgeMax = Math.max(edgeMax, Math.abs((x - p.x) * lx + (y - p.y) * ly));
  }
}
console.log('Bord visuel maximal des bandes :', edgeMax, '| demi-largeur physique :', track.halfWidth);
check('les bandes de bord atteignent le bord physique', edgeMax >= track.halfWidth - 0.01, edgeMax.toFixed(3) + ' / ' + track.halfWidth);
let startMax = 0;
const start = track.pointAt(0);
const startLx = -Math.sin(start.heading), startLy = Math.cos(start.heading);
for (const mesh of groups[0].children) {
  const attr = mesh.geometry && mesh.geometry.attributes && mesh.geometry.attributes.position;
  if (!attr || !attr.count) continue;
  let line = true;
  for (let i = 0; i < attr.count; i++) if (Math.abs(attr.getY(i) - 0.052) > 1e-6) { line = false; break; }
  if (!line) continue;
  for (let i = 0; i < attr.count; i++) startMax = Math.max(startMax, Math.abs((attr.getX(i) - start.x) * startLx + (-attr.getZ(i) - start.y) * startLy));
}
check('ligne de départ à la largeur de la piste', startMax >= track.halfWidth - 0.01, startMax.toFixed(3) + ' / ' + track.halfWidth);
const far = track.pts.reduce((a, b) => Math.hypot(b.x, b.y) > Math.hypot(a.x, a.y) ? b : a);
st.x = far.x;
st.y = far.y;
box.Render.render(st, track, timing, 1 / 60, { paused: false, started: true, track });
const sun = lights[0];
const shadowTargetError = sun ? Math.hypot(sun.target.position.x - st.x, sun.target.position.z + st.y) : Infinity;
const shadowPositionOk = sun && Math.abs(sun.position.x - (st.x - 45)) < 1e-6 && Math.abs(sun.position.z - (-st.y + 55)) < 1e-6;
check('soleil et cible d’ombre suivent le kart', lights.length === 1 && shadowTargetError < 1e-6 && shadowPositionOk, 'erreur cible ' + shadowTargetError);
const beforePause = classCalls.length;
box.Render.setPaused(true);
const pauseShown = classCalls.slice(beforePause).some(c => c.id === 'paused' && c.name === 'show' && c.force === true);
check('setPaused affiche immédiatement le voile de pause', pauseShown, JSON.stringify(classCalls.slice(beforePause)));
console.log(failures === 0 ? 'TOUS LES CONTROLES RENDER PASSENT' : failures + ' DEFAUT(S) RENDER');
process.exit(failures ? 1 : 0);
