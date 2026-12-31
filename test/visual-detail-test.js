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
console.log(JSON.stringify({ trackLength: track.length, runoffMeshes: runoff.length, treeDrawCalls: trees.length, treeVertices, coniferLayers: conifers.length, crownLayers: crowns.length }, null, 2));
console.log('PASS détails visuels: asphalte, herbe, bordures, zones de sortie et arbres sans changer le tracé');
