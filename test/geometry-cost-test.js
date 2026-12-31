const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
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
const geometries = new Set();
scene.traverse(object => { if (object.geometry) geometries.add(object.geometry); });
let vertices = 0, indices = 0, bytes = 0;
for (const geometry of geometries) {
  for (const name of Object.keys(geometry.attributes)) {
    const attribute = geometry.attributes[name];
    bytes += attribute.array.byteLength;
    if (name === 'position') vertices += attribute.count;
  }
  if (geometry.index) {
    indices += geometry.index.count;
    bytes += geometry.index.array.byteLength;
  }
}
const alternating = [];
scene.traverse(object => {
  if (object.name !== 'curb-alternating') return;
  const attribute = object.geometry && object.geometry.attributes.position;
  if (attribute && attribute.count) alternating.push({ vertices: attribute.count, color: object.material.color.getHexString() });
});
let tireVertices = 0, tireDrawCalls = 0;
scene.traverse(object => {
  if (!object.isInstancedMesh || object.name.indexOf('tire-') !== 0) return;
  tireDrawCalls++;
  tireVertices += object.count * object.geometry.attributes.position.count;
});
let treeVertices = 0, treeDrawCalls = 0;
scene.traverse(object => {
  if (!object.isInstancedMesh || object.name.indexOf('tree-') !== 0) return;
  treeDrawCalls++;
  treeVertices += object.count * object.geometry.attributes.position.count;
});
const result = { geometries: geometries.size, vertices, indices, approximateMiB: bytes / 1048576, tireVertices, tireDrawCalls, treeVertices, treeDrawCalls, alternating };
console.log(JSON.stringify(result, null, 2));
assert(treeDrawCalls > 0 && treeDrawCalls <= 10, 'les arbres doivent rester dans un budget de 10 appels de dessin');
assert(treeVertices > 0 && treeVertices < 1000000, 'trop de sommets instanciés pour les arbres: ' + treeVertices);
assert(tireDrawCalls > 0 && tireDrawCalls <= 10, 'les pneus doivent rester dans un budget de 10 appels de dessin');
assert(tireVertices > 0 && tireVertices < 2000000, 'trop de sommets instanciés pour les pneus: ' + tireVertices);
assert.equal(alternating.length, 2, 'les deux bordures alternées doivent être présentes');
assert(alternating.every(mesh => mesh.vertices > 1000), 'les bordures alternées ne doivent pas être vides');
assert(vertices < 100000, 'trop de sommets pour un démarrage fluide sur Mac 8 Go: ' + vertices);
assert(indices < 300000, 'trop d’indices pour un démarrage fluide sur Mac 8 Go: ' + indices);
console.log('PASS coût géométrique borné pour le démarrage sur Mac 8 Go');
