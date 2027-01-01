const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const root = path.join(__dirname, '..');
const elements = {};
const ctx = new Proxy({}, { get(o, k) { if (!(k in o)) o[k] = () => {}; return o[k]; }, set(o, k, v) { o[k] = v; return true; } });
const box = { console, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
  window: { innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, addEventListener() {} },
  document: { getElementById(id) { return elements[id] || (elements[id] = { hidden: true, style: {}, classList: { toggle() {} }, textContent: '', width: 348, height: 234, getContext() { return ctx; } }); } } };
vm.createContext(box);
for (const file of ['three.min.js', 'track-data.js', 'track.js', 'physics.js', 'render.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, 'js', file), 'utf8'), box, { filename: file });
}
let scene;
box.THREE.WebGLRenderer = class { constructor() { this.shadowMap = {}; } setPixelRatio() {} setSize() {} render(value) { scene = value; } };
box.Render.init({});
const track = box.Track.build();
box.Render.build(track);
box.Render.makeKart();
const st = box.Physics.createState(track, 10, 0);
box.Render.render(st, track, { lap: 1, time: 0, last: null, best: null, invalid: false, started: true }, 1 / 60, { paused: false, started: true, track });
const objects = [];
scene.traverse(object => objects.push(object));
const named = name => objects.filter(object => object.name === name);
const instanced = objects.filter(object => object.isInstancedMesh);

assert.strictEqual(track.length, 5144.105957395671, 'le tracé ne doit pas changer');
assert.strictEqual(track.count, 1029);
assert.strictEqual(track.halfWidth, 5.8);
assert.strictEqual(track.wallDist, 8);
const road = named('asphalt')[0];
assert(road && road.material.map && road.material.map.isDataTexture, 'asphalte avec texture procédurale');
assert(road.material.bumpMap && road.material.bumpMap.isDataTexture, 'relief de l’asphalte');
assert(road.geometry.attributes.uv && road.geometry.attributes.uv.count === road.geometry.attributes.position.count, 'UV de l’asphalte');
const grass = named('grass-ground')[0];
assert(grass && grass.material.map && grass.material.map.isDataTexture, 'herbe avec texture procédurale');
assert(grass.material.map.repeat.x >= 500 && grass.material.map.repeat.y >= 500, 'répétition fine de l’herbe');
const curbs = named('curb-alternating');
assert.strictEqual(curbs.length, 2, 'deux bordures alternées');
for (const curb of curbs) {
  const attribute = curb.geometry.attributes.position;
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < attribute.count; i++) { minY = Math.min(minY, attribute.getY(i)); maxY = Math.max(maxY, attribute.getY(i)); }
  assert(minY >= 0.039 && maxY >= 0.08, 'bordure surélevée avec faces verticales');
  assert(curb.castShadow && curb.receiveShadow);
}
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
const runoff = named('runoff-alternating');
assert.strictEqual(runoff.length, 2, 'deux zones de sortie tondues');
for (const mesh of runoff) {
  assert(mesh.material.map && mesh.material.map.isDataTexture, 'texture des zones de sortie');
  const attribute = mesh.geometry.attributes.position;
  let minLateral = Infinity, maxLateral = 0;
  for (let i = 0; i < attribute.count; i++) {
    const lateral = Math.abs(nearestGlobal(attribute.getX(i), -attribute.getZ(i)));
    minLateral = Math.min(minLateral, lateral);
    maxLateral = Math.max(maxLateral, lateral);
  }
  assert(minLateral < track.halfWidth + 0.15 && maxLateral > track.wallDist - 0.15, 'zone de sortie de la piste aux pneus: ' + minLateral.toFixed(3) + ' -> ' + maxLateral.toFixed(3));
  assert(maxLateral <= track.wallDist + 0.15, 'la zone de sortie ne doit pas traverser les pneus');
}
const trunks = named('tree-trunk');
const conifers = named('tree-conifer');
const crowns = named('tree-crown');
assert.strictEqual(trunks.length, 1);
assert(trunks[0].count > 100 && trunks[0].geometry.parameters.radialSegments >= 10, 'tronc détaillés');
assert(conifers.length >= 3 && conifers.every(mesh => mesh.geometry.type === 'ConeGeometry' && mesh.geometry.parameters.radialSegments >= 16), 'conifères à plusieurs étages');
assert(crowns.length >= 2 && crowns.every(mesh => mesh.geometry.type === 'IcosahedronGeometry' && mesh.geometry.parameters.detail >= 1), 'feuillus à plusieurs couronnes');
const trees = [...trunks, ...conifers, ...crowns];
assert(trees.every(mesh => mesh.count > 0 && mesh.castShadow && mesh.receiveShadow), 'arbres et ombres activés');
const treeVertices = trees.reduce((sum, mesh) => sum + mesh.count * mesh.geometry.attributes.position.count, 0);
assert(trees.length <= 10, 'au maximum 10 appels de dessin pour les arbres');
assert(treeVertices > 0 && treeVertices < 1000000, 'budget des arbres: ' + treeVertices);
const K = box.Physics.KART;
const kart = named('kart')[0];
assert(kart, 'groupe du kart détaillé');
const chassis = named('kart-chassis');
assert(chassis.length > 0 && chassis.every(mesh => mesh.material.isMeshPhysicalMaterial && mesh.material.clearcoat > 0), 'peinture rouge à vernis physique');
const carbon = named('kart-carbon');
assert(carbon.length > 0 && carbon.every(mesh => mesh.material.map && mesh.material.map.isDataTexture), 'carbone texturé');
const sidewalls = named('kart-tire-sidewall');
assert.strictEqual(sidewalls.length, 8, 'deux flancs arrondis par roue');
assert(sidewalls.every(mesh => Math.abs(mesh.geometry.parameters.radius + mesh.geometry.parameters.tube - K.wheelRadius) < 1e-6), 'rayon des flancs aligné sur la physique');
const barrierTires = [...named('tire-stack'), ...named('tire-liner')];
assert(barrierTires.length > 0 && barrierTires.every(mesh => mesh.material.bumpMap && mesh.material.bumpMap.isDataTexture), 'relief de caoutchouc sur les murs de pneus');
const limbs = named('driver-limb');
assert(limbs.length >= 6 && limbs.every(mesh => mesh.geometry.type === 'CapsuleGeometry'), 'bras et jambes articulés du pilote');
const torso = named('driver-torso')[0];
assert(torso && torso.geometry.type === 'CapsuleGeometry', 'torse du pilote');
const shell = named('helmet-shell')[0];
assert(shell && shell.geometry.type === 'SphereGeometry' && shell.geometry.parameters.widthSegments >= 24 && shell.geometry.parameters.heightSegments >= 16, 'casque à haute définition');
assert(shell.material.isMeshPhysicalMaterial && shell.material.clearcoat > 0, 'vernis du casque');
const visor = named('helmet-visor')[0];
assert(visor && visor.geometry.type === 'SphereGeometry' && visor.geometry.parameters.phiStart > 0 && visor.material.transparent, 'visière courbe et teintée');
assert(visor.geometry.parameters.radius > shell.geometry.parameters.radius * 1.05 && visor.material.depthWrite === false, 'visière extérieur à la coque sans artefact de profondeur');
visor.geometry.computeBoundingBox();
const visorCenter = visor.geometry.boundingBox.getCenter(new box.THREE.Vector3());
assert(visorCenter.x > 0, 'visière orientée vers l’avant du kart');
const spoiler = named('helmet-spoiler')[0];
assert(spoiler && spoiler.position.x < 0, 'spoiler à l’arrière du casque');
const vents = named('helmet-vent');
assert(vents.length >= 3 && vents.every(mesh => mesh.position.x < 0), 'entrées d’air arrière du casque');
assert(named('steering-spoke').length >= 3, 'volant à trois branches');
const kartMeshes = [];
kart.traverse(object => { if (object.isMesh) kartMeshes.push(object); });
assert(kartMeshes.length > 40 && kartMeshes.length < 220, 'budget de pièces du kart: ' + kartMeshes.length);
assert(kartMeshes.every(mesh => {
  const array = mesh.geometry.attributes.position.array;
  for (let i = 0; i < array.length; i++) if (!Number.isFinite(array[i])) return false;
  return true;
}), 'coordonnées finies pour toutes les pièces du kart et du pilote');
assert(kartMeshes.every(mesh => mesh.name === 'kart-contact-shadow' ? !mesh.castShadow && !mesh.receiveShadow : mesh.castShadow && mesh.receiveShadow), 'ombres sur le kart et le pilote, sans ombre projetée par le voile de contact');
console.log(JSON.stringify({ trackLength: track.length, runoffMeshes: runoff.length, treeDrawCalls: trees.length, treeVertices, coniferLayers: conifers.length, crownLayers: crowns.length, kartMeshes: kartMeshes.length, driverLimbs: limbs.length, tireSidewalls: sidewalls.length }, null, 2));
console.log('PASS détails visuels: piste, arbres, kart rouge/noir, roues, pilote et casque sans changer le tracé');
