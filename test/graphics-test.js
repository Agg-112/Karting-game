const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = path.join(__dirname, '..');
const elements = {};
const drawCalls = [];
const ctx = new Proxy({}, { get(o, k) { if (!(k in o)) o[k] = (...args) => { drawCalls.push({ method: k, args }); }; return o[k]; }, set(o, k, v) { o[k] = v; return true; } });
const box = { console, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
  window: { innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, addEventListener() {} },
  document: { getElementById(id) { return elements[id] || (elements[id] = { hidden: true, style: {}, classList: { toggle() {} }, textContent: '', width: 348, height: 234, getContext() { return ctx; } }); } } };
vm.createContext(box);
for (const file of ['three.min.js', 'track-data.js', 'track.js', 'physics.js', 'render.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'js', file), 'utf8'), box, { filename: file });
}
let scene, camera;
box.THREE.WebGLRenderer = class { constructor() { this.shadowMap = {}; } setPixelRatio() {} setSize() {} render(value, valueCamera) { scene = value; camera = valueCamera; } };
box.Render.init({});
const track = box.Track.build();
box.Render.build(track);
box.Render.makeKart();
const st = box.Physics.createState(track, 10, 0);
const timing = { lap: 1, time: 0, last: null, best: null, invalid: false, started: false };
function render(dt = 1 / 60) { box.Render.render(st, track, timing, dt, { paused: false, started: true, track }); }
function objects() { const result = []; scene.traverse(object => result.push(object)); return result; }
function named(name) { return objects().filter(object => object.name === name); }

st.x = 123; st.y = -45; st.wheelSteer[0] = .2;
render();
const sky = named('procedural-sky')[0];
assert(sky && sky.geometry.type === 'SphereGeometry' && sky.geometry.parameters.radius === 650, 'ciel procédural à grand rayon');
assert(sky.geometry.parameters.widthSegments === 32 && sky.geometry.parameters.heightSegments === 16, 'définition du ciel');
assert(sky.material.vertexColors && sky.material.side === box.THREE.BackSide && sky.material.depthWrite === false, 'dégradé du ciel sans écriture de profondeur');
assert(sky.geometry.attributes.color.count === sky.geometry.attributes.position.count, 'une couleur par sommet du ciel');
const world = named('procedural-world')[0];
assert(world && Math.abs(world.position.x - 123) < 1e-9 && Math.abs(world.position.z - 45) < 1e-9, 'ciel centré sur le kart');
const sunDisc = named('sun-disc')[0];
assert(sunDisc && sunDisc.geometry.type === 'CircleGeometry' && sunDisc.quaternion.equals(camera.quaternion), 'disque solaire face à la caméra');

const mountains = named('distant-mountains')[0];
assert(mountains && mountains.geometry.attributes.position.count === 258 && mountains.geometry.index.count === 768, 'relief lointain procédural');
assert(mountains.parent === world, 'relief lointain centré sur le kart comme le ciel');
let minMountainRadius = Infinity;
const mountainPositions = mountains.geometry.attributes.position;
for (let i = 0; i < mountainPositions.count; i++) minMountainRadius = Math.min(minMountainRadius, Math.hypot(mountainPositions.getX(i), mountainPositions.getZ(i)));
assert(minMountainRadius >= 359 - 1e-9, 'aucun relief ne traverse la zone locale du kart: ' + minMountainRadius);
assert(mountains.material.vertexColors && mountains.material.fog, 'montagnes colorées et fondues dans la brume');
const road = named('asphalt')[0];
assert(road.material.map.image.width === 512 && road.material.map.image.height === 512, 'asphalte 512 × 512');
assert(road.material.bumpMap.image.width === 512 && road.material.bumpScale > .028, 'relief d’asphalte renforcé');
const conifers = named('tree-conifer');
assert(conifers.length === 4 && conifers.every(mesh => mesh.geometry.parameters.radialSegments === 20 && mesh.geometry.parameters.heightSegments === 3), 'conifères plus détaillés');

assert(named('start-gantry').length === 3, 'deux poteaux et une poutre de départ');
const gantry = named('start-gantry'), start = track.pointAt(0), startLeft = new box.THREE.Vector3(-Math.sin(start.heading), 0, -Math.cos(start.heading));
scene.updateMatrixWorld(true);
const posts = gantry.filter(mesh => mesh.geometry.parameters.height === 4.4), beam = gantry.find(mesh => mesh.geometry.parameters.height === .32);
assert.strictEqual(posts.length, 2, 'poteaux du portique identifiés');
for (const post of posts) {
  const lateral = (post.position.x - start.x) * startLeft.x + (post.position.z + start.y) * startLeft.z;
  assert(Math.abs(Math.abs(lateral) - (track.halfWidth + 1.25)) < 1e-9 && post.position.y === 2.2, 'poteau aligné hors de la piste');
}
const beamDirection = new box.THREE.Vector3(1, 0, 0).transformDirection(beam.matrixWorld);
assert(Math.abs(beamDirection.dot(startLeft)) > 1 - 1e-9 && Math.abs(beam.geometry.parameters.width - 2 * (track.halfWidth + 1.25)) < 1e-9, 'poutre parallèle à la ligne et à la bonne largeur');
const startLights = named('start-light');
assert.strictEqual(startLights.length, 5, 'cinq feux de départ');
assert(startLights.every(light => light.material.color.getHexString() === 'ff2038'), 'feux rouges avant le départ');
timing.started = true;
render();
assert(startLights.every(light => light.material.color.getHexString() === '35ff7a' && light.material.emissiveIntensity === 2.6), 'feux verts après le franchissement');
const panels = named('trackside-panel')[0], panelLegs = named('trackside-panel-leg')[0];
assert(panels && panels.isInstancedMesh && panels.count > 0 && panels.instanceColor, 'panneaux instanciés et colorés');
assert(panelLegs && panelLegs.isInstancedMesh && panelLegs.count === panels.count * 2, 'deux pieds par panneau, en deux appels de dessin');

const treads = named('kart-tire-tread');
assert.strictEqual(treads.length, 4, 'une sculpture instanciée par roue');
assert(treads.every(mesh => mesh.isInstancedMesh && mesh.count === 18), 'dix-huit sculptures par pneu');
assert.strictEqual(named('kart-brake-disc').length, 4, 'quatre disques de frein');
const calipers = named('kart-brake-caliper');
assert.strictEqual(calipers.length, 4, 'quatre étriers de frein');
assert(calipers.every(caliper => caliper.parent.isGroup && !caliper.parent.isInstancedMesh && caliper.parent.rotation.z === 0), 'étriers fixes pendant la rotation des roues');
const steering = named('steering-wheel')[0];
assert(steering && Math.abs(steering.rotation.z + .2 * 2.4) < 1e-9, 'volant animé par la direction');
st.wheelSteer[0] = 0;
render();
assert(Math.abs(steering.rotation.z) < 1e-9, 'retour du volant au centre');
const contact = named('kart-contact-shadow')[0];
assert(contact && contact.geometry.type === 'PlaneGeometry' && contact.material.transparent && contact.material.map.isDataTexture, 'ombre de contact radiale');
assert(!contact.castShadow && !contact.receiveShadow && contact.position.y > .025, 'voile de contact au sol sans double ombre');

const smoke = named('smoke-puff');
assert.strictEqual(smoke.length, 18, 'pool de fumée borné');
assert(smoke.every(puff => puff.geometry.type === 'PlaneGeometry' && puff.material.map.isDataTexture && puff.material.transparent), 'fumée radiale procédurale');
st.u = 10; st.v = 0; st.wheelSlip[2] = .8;
render(.05); render(.05); render(.05);
const visibleSmoke = smoke.filter(puff => puff.visible);
assert(visibleSmoke.length > 0, 'fumée émise pendant le patinage');
assert(visibleSmoke.every(puff => puff.quaternion.equals(camera.quaternion) && puff.material.opacity > 0), 'fumée face à la caméra et fondu vivant');

drawCalls.length = 0;
render();
const baseStrokes = drawCalls.filter(call => call.method === 'stroke').length;
const tutorialLine = track.pts.filter((point, index) => index % 4 === 0).map(point => ({ x: point.x + 1, y: point.y }));
drawCalls.length = 0;
box.Render.render(st, track, timing, 1 / 60, { paused: false, started: true, track, tutorialLine, tutorial: true });
const tutorialStrokes = drawCalls.filter(call => call.method === 'stroke').length;
assert.strictEqual(baseStrokes, 1, 'la minimap normale ne dessine que le tracé central');
assert.strictEqual(tutorialStrokes, baseStrokes + 1, 'le tutoriel ajoute une seule trajectoire');
assert.strictEqual(ctx.strokeStyle, '#55ef9a', 'la trajectoire du bot est verte');
assert(drawCalls.filter(call => call.method === 'lineTo').length >= tutorialLine.length, 'tous les points de la trajectoire sont dessinés');

console.log(JSON.stringify({ skyVertices: sky.geometry.attributes.position.count, mountainVertices: mountains.geometry.attributes.position.count, minMountainRadius,
  asphaltTexture: road.material.map.image.width, startLights: startLights.length, panels: panels.count,
  treadInstances: treads.reduce((sum, mesh) => sum + mesh.count, 0), visibleSmoke: visibleSmoke.length, tutorialLinePoints: tutorialLine.length, tutorialStrokes }, null, 2));
console.log('PASS graphismes procéduraux: ciel, relief, départ, panneaux, asphalte, arbres, pneus, freins, volant, ombre et fumée animés');
