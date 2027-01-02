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
let scene, geometryDisposals = 0, materialDisposals = 0, textureDisposals = 0;
const geometryDispose = box.THREE.BufferGeometry.prototype.dispose;
const materialDispose = box.THREE.Material.prototype.dispose;
const textureDispose = box.THREE.Texture.prototype.dispose;
box.THREE.BufferGeometry.prototype.dispose = function () { geometryDisposals++; return geometryDispose.call(this); };
box.THREE.Material.prototype.dispose = function () { materialDisposals++; return materialDispose.call(this); };
box.THREE.Texture.prototype.dispose = function () { textureDisposals++; return textureDispose.call(this); };
box.THREE.WebGLRenderer = class { constructor() { this.shadowMap = {}; } setPixelRatio() {} setSize() {} render(value) { scene = value; } };
box.Render.init({});
function counts() {
  let meshes = 0;
  const geometries = new Set(), textures = new Set();
  scene.traverse(object => {
    if (object.isMesh) meshes++;
    if (object.geometry) geometries.add(object.geometry);
    if (object.material) for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      for (const key of Object.keys(material)) if (material[key] && material[key].isTexture) textures.add(material[key]);
    }
  });
  return { sceneChildren: scene.children.length, meshes, geometries: geometries.size, textures: textures.size };
}
function buildAndRender(id) {
  const track = box.Track.build(id);
  const st = box.Physics.createState(track, 10, 0);
  box.Render.build(track);
  box.Render.makeKart();
  box.Render.render(st, track, { lap: 1, time: 0, last: null, best: null, invalid: false, started: true }, 1 / 60, { paused: false, started: true, track });
}
buildAndRender('nurburgring');
const initial = counts();
console.log('initial', initial);
for (let i = 0; i < 3; i++) {
  box.Render.disposeKart();
  buildAndRender(i % 2 ? 'forest' : 'coastal');
  const current = counts();
  console.log('cycle ' + (i + 1), current);
  assert.deepStrictEqual(current, initial, 'un changement de circuit/kart ne doit laisser aucun mesh ou ressource active en plus');
}
assert(geometryDisposals > 0 && materialDisposals > 0 && textureDisposals > 0, 'les ressources GPU doivent être libérées');
console.log(JSON.stringify({ geometryDisposals, materialDisposals, textureDisposals }));
console.log('PASS changement de circuit/kart sans fuite de scène ni de ressources');
